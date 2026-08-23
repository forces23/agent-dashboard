import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import { logUsage, overLimit } from "./costlog";

// Image generation through OpenRouter's dedicated /images endpoint — the key in
// .env already covers it. Text-to-image and image-to-image are the SAME call:
// every image model accepts `input_references`, so editing is one optional array.
// Note this bypasses lib/agent.ts and the AI SDK entirely; it's a plain fetch.

const ENDPOINT = "https://openrouter.ai/api/v1/images";
const MEDIA_DIR = join(process.cwd(), "public", "media");
const DEFAULT_MODEL = "qwen/qwen-image-3";

export type ImageResult =
  | { ok: true; url: string; path: string; cost: number; model: string }
  | { ok: false; message: string };

const EXT: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif",
};

// OpenRouter can't fetch localhost, so a local /media path has to travel as bytes.
// Without this, "make the one you just made warmer" silently fails.
function toReference(src: string): { type: "image_url"; image_url: { url: string } } | null {
  if (/^https?:\/\//i.test(src)) return { type: "image_url", image_url: { url: src } };
  const rel = src.replace(/^\/?media\//, "").replace(/^\/+/, "");
  if (rel.includes("..")) return null;                       // stay inside public/media
  try {
    const bytes = readFileSync(join(MEDIA_DIR, rel));
    const ext = rel.split(".").pop()?.toLowerCase() ?? "png";
    const mime = Object.entries(EXT).find(([, e]) => e === ext)?.[0] ?? "image/png";
    return { type: "image_url", image_url: { url: `data:${mime};base64,${bytes.toString("base64")}` } };
  } catch { return null; }
}

export async function generateImage({ prompt, images = [], aspect, signal, sessionId, runId }: {
  prompt: string;
  /** http(s) URLs or /media/... paths from earlier generations — turns this into image-to-image. */
  images?: string[];
  aspect?: string;
  signal?: AbortSignal;
  sessionId?: string;
  runId?: string;
}): Promise<ImageResult> {
  if (!process.env.OPENROUTER_API_KEY) return { ok: false, message: "OPENROUTER_API_KEY is not set." };
  // Images cost real money — respect the same ceiling the chat routes do.
  if (overLimit()) return { ok: false, message: "Monthly spend limit reached — image not generated." };

  const model = process.env.IMAGE_MODEL || DEFAULT_MODEL;
  const refs = images.map(toReference).filter((r): r is NonNullable<ReturnType<typeof toReference>> => !!r);
  if (images.length && !refs.length) return { ok: false, message: "Couldn't read any of the reference images." };

  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt, n: 1, ...(aspect ? { aspect_ratio: aspect } : {}), ...(refs.length ? { input_references: refs } : {}) }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(180_000)]) : AbortSignal.timeout(180_000),
    });
    if (!res.ok) return { ok: false, message: `Image API returned ${res.status}: ${(await res.text()).slice(0, 200)}` };

    const data = await res.json() as {
      data?: { b64_json?: string; media_type?: string }[];
      usage?: { cost?: number };
      error?: { message?: string };
    };
    const first = data.data?.[0];
    if (!first?.b64_json) return { ok: false, message: data.error?.message ?? "No image came back." };

    mkdirSync(MEDIA_DIR, { recursive: true });
    const ext = EXT[first.media_type ?? "image/png"] ?? "png";
    const slug = prompt.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "image";
    const file = `${Date.now()}-${slug}.${ext}`;
    writeFileSync(join(MEDIA_DIR, file), Buffer.from(first.b64_json, "base64"));

    // Sidecar so the gallery can show what made this, and what it cost. The cost
    // also lives in usage.jsonl, but nothing there ties a row to a filename.
    const cost = data.usage?.cost ?? 0;
    try {
      writeFileSync(join(MEDIA_DIR, `${file}.json`), JSON.stringify({
        prompt, model, cost, at: new Date().toISOString(), ...(refs.length ? { editedFrom: images } : {}),
      }, null, 2));
    } catch { /* the image is what matters */ }

    // Unlike the AI-SDK chat path (which logs costUsd: 0), OpenRouter reports the
    // real dollar figure here — so this is genuine spend, not an estimate.
    logUsage({ ts: new Date().toISOString(), model, category: "image", promptTokens: 0, completionTokens: 0, costUsd: cost, costSource: "measured", sessionId, runId });

    return { ok: true, url: `/media/${file}`, path: join(MEDIA_DIR, file), cost, model };
  } catch (e) {
    return { ok: false, message: `Image generation failed: ${e instanceof Error ? e.message : String(e)}` };
  }
}
