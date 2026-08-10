import { NextRequest, NextResponse } from "next/server";
import { readdirSync, readFileSync, statSync, unlinkSync } from "fs";
import { join } from "path";

export const runtime = "nodejs";

const MEDIA_DIR = join(process.cwd(), "public", "media");
const IMAGE = /\.(png|jpe?g|webp|gif)$/i;
const VIDEO = /\.(mp4|webm|mov)$/i;

type Item = {
  file: string; url: string; kind: "image" | "video"; bytes: number; at: string;
  prompt?: string; model?: string; cost?: number; editedFrom?: string[];
};

// GET /api/media — everything generated, newest first. Metadata comes from the
// per-file .json sidecar written by lib/image.ts; files made before sidecars
// existed still list, they just show less.
export async function GET() {
  let names: string[] = [];
  try { names = readdirSync(MEDIA_DIR); } catch { return NextResponse.json({ items: [], totalCost: 0 }); }

  const items: Item[] = [];
  for (const file of names) {
    const isImage = IMAGE.test(file);
    if (!isImage && !VIDEO.test(file)) continue;   // skips the .json sidecars too
    const full = join(MEDIA_DIR, file);
    let bytes = 0, mtime = new Date();
    try { const s = statSync(full); bytes = s.size; mtime = s.mtime; } catch { continue; }

    const item: Item = { file, url: `/media/${file}`, kind: isImage ? "image" : "video", bytes, at: mtime.toISOString() };
    try {
      const meta = JSON.parse(readFileSync(`${full}.json`, "utf8"));
      Object.assign(item, {
        prompt: meta.prompt, model: meta.model, cost: meta.cost,
        at: meta.at ?? item.at, editedFrom: meta.editedFrom,
      });
    } catch { /* no sidecar — filename and mtime carry it */ }
    items.push(item);
  }

  items.sort((a, b) => b.at.localeCompare(a.at));
  return NextResponse.json({ items, totalCost: items.reduce((s, i) => s + (i.cost ?? 0), 0) });
}

// DELETE /api/media?file=<name> — generated files are large (1-5MB each), so the
// gallery needs a way to throw one away. Name only; no paths.
export async function DELETE(req: NextRequest) {
  const file = req.nextUrl.searchParams.get("file") ?? "";
  if (!file || file.includes("/") || file.includes("..")) {
    return NextResponse.json({ error: "bad file name" }, { status: 400 });
  }
  if (!IMAGE.test(file) && !VIDEO.test(file)) {
    return NextResponse.json({ error: "not a media file" }, { status: 400 });
  }
  try { unlinkSync(join(MEDIA_DIR, file)); } catch { return NextResponse.json({ error: "not found" }, { status: 404 }); }
  try { unlinkSync(join(MEDIA_DIR, `${file}.json`)); } catch { /* sidecar may not exist */ }
  return NextResponse.json({ ok: true });
}
