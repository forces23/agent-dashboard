import { NextResponse } from "next/server";
import { groundingStatus } from "@/lib/tools";
import { searchesToday } from "@/lib/costlog";

export const runtime = "nodejs";

// GET /api/grounding — what web grounding the shared runtime actually has, plus
// today's call count against the free-tier quota. Read-only; no keys leave here.
export async function GET() {
  return NextResponse.json({
    ...groundingStatus(),
    usedToday: searchesToday(),
    dailyLimit: Number(process.env.SEARCH_DAILY_LIMIT ?? 100),
  });
}
