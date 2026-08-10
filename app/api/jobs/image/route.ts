import { NextRequest, NextResponse } from "next/server";
import { generateImage } from "@/lib/image";

export const runtime = "nodejs";
export const maxDuration = 300;

// POST /api/jobs/image  { prompt, images?, aspect? }
// Synchronous on purpose: images come back in seconds, so there's nothing to poll.
// (Video is the one that needs submit -> poll -> artifact; that stub is still 501.)
// Text-to-image and image-to-image are the same call — `images` makes it an edit.
export async function POST(req: NextRequest) {
  const { prompt, images, aspect } = await req.json();
  if (!prompt) return NextResponse.json({ error: "prompt required" }, { status: 400 });

  const r = await generateImage({ prompt, images, aspect });
  if (!r.ok) return NextResponse.json({ error: r.message }, { status: 502 });
  return NextResponse.json({ url: r.url, cost: r.cost, model: r.model });
}
