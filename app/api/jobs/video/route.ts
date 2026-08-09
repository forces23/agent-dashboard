import { NextRequest, NextResponse } from "next/server";

// Video renders cost real money — route approvals through Discord before
// submitting (see DISCORD_WEBHOOK_URL) once wired.
export async function POST(req: NextRequest) {
  const { prompt } = await req.json();
  // TODO: call `${process.env.VIDEO_API_BASE_URL}` with VIDEO_API_KEY
  return NextResponse.json({ status: "not_configured", prompt }, { status: 501 });
}
