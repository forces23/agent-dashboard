import { NextRequest, NextResponse } from "next/server";
import { readValidatedJson, videoRequestSchema } from "@/lib/api-contracts";

// Video renders cost real money — route approvals through Discord before
// submitting (see DISCORD_WEBHOOK_URL) once wired.
export async function POST(req: NextRequest) {
  const parsed = await readValidatedJson(req, videoRequestSchema);
  if (!parsed.ok) return parsed.response;
  const { prompt } = parsed.data;
  // TODO: call `${process.env.VIDEO_API_BASE_URL}` with VIDEO_API_KEY
  return NextResponse.json({ status: "not_configured", prompt }, { status: 501 });
}
