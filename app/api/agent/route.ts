import { NextRequest } from "next/server";
import { agentStream } from "@/lib/agent";
import { overLimit } from "@/lib/costlog";
import { classify, resolve } from "@/lib/router";
import { resolveAllowedPath } from "@/lib/filesystem-security";

export const runtime = "nodejs";
export const maxDuration = 300;

function json(o: unknown, status: number) {
  return new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
}

// POST /api/agent  { messages, model?, topic?, folder? }
// Unified tool-using runtime for any (non-subscription) model. SSE stream.
export async function POST(req: NextRequest) {
  if (overLimit()) return json({ error: "Monthly spend limit reached. Raise MONTHLY_SPEND_LIMIT or wait." }, 429);
  const { messages, model, topic, folder } = await req.json();
  let safeFolder: string | undefined;
  if (folder) {
    const allowed = resolveAllowedPath(folder);
    if (!allowed) return json({ error: "folder is outside AGENT_OS_ALLOWED_ROOTS" }, 403);
    safeFolder = allowed;
  }
  let modelId = model as string | undefined;
  let category: string | undefined;
  if (!modelId) {
    const cat = await classify(messages?.at?.(-1)?.content ?? "");
    category = cat;
    // A category with no `model` (e.g. one that only named a tool) must not kill
    // the request — fall back to the default rather than 400ing the user.
    modelId = resolve(cat).model ?? resolve(undefined).model;
  }
  if (!modelId) return json({ error: "No chat model resolved for this request." }, 400);

  const stream = await agentStream({ model: modelId, category, messages, topic, folder: safeFolder });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" } });
}
