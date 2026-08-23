import { NextRequest, NextResponse } from "next/server";
import { generateImage } from "@/lib/image";
import { imageRequestSchema, readValidatedJson } from "@/lib/api-contracts";

export const runtime = "nodejs";
export const maxDuration = 300;

// POST /api/jobs/image  { prompt, images?, aspect? }
// Synchronous on purpose: images come back in seconds, so there's nothing to poll.
// (Video is the one that needs submit -> poll -> artifact; that stub is still 501.)
// Text-to-image and image-to-image are the same call — `images` makes it an edit.
export async function POST(req: NextRequest) {
  const parsed = await readValidatedJson(req, imageRequestSchema);
  if (!parsed.ok) return parsed.response;
  const { prompt, images, aspect } = parsed.data;

  const r = await generateImage({ prompt, images, aspect, signal: req.signal });
  if (!r.ok) return NextResponse.json({ error: r.message }, { status: 502 });
  return NextResponse.json({ url: r.url, cost: r.cost, model: r.model });
}
