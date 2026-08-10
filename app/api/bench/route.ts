import { NextRequest, NextResponse } from "next/server";
import { benchReport } from "@/lib/bench";

export const runtime = "nodejs";
export const maxDuration = 60;

// GET /api/bench           — the joined report; refetches only when the 8-hour
//                            slot has rolled over (00:00 / 08:00 / 16:00 local),
//                            so at most 3 Artificial Analysis calls a day.
// GET /api/bench?force=1   — refresh now, ignoring the slot.
//
// Shaped so a scheduler (Phase 13, or launchd) can hit it unchanged.
export async function GET(req: NextRequest) {
  const force = req.nextUrl.searchParams.get("force") === "1";
  try {
    return NextResponse.json(await benchReport(force));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
