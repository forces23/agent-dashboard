import { NextRequest, NextResponse } from "next/server";

// Generation endpoints are job queues, not chat: submit -> poll -> artifact.
// Wire your image API here once chosen (must expose a programmatic API).
export async function POST(req: NextRequest) {
  const { prompt } = await req.json();
  // TODO: call `${process.env.IMAGE_API_BASE_URL}` with IMAGE_API_KEY
  return NextResponse.json({ status: "not_configured", prompt }, { status: 501 });
}
