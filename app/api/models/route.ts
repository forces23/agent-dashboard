import { NextResponse } from "next/server";
import { rankedModels } from "@/lib/bench";

export const runtime = "nodejs";

// GET /api/models — every tool-capable OpenRouter model, best-graded first.
// The picker shows the top 10 and searches the rest; the order re-sorts itself as
// Artificial Analysis grades refresh (every 8h), so the shortlist is never stale.
// Served from cached grades + the cached price table — no upstream call per request.
export async function GET() {
  try {
    const models = await rankedModels();
    return NextResponse.json({ models, graded: models.filter((m) => m.index != null).length });
  } catch (err) {
    return NextResponse.json({ models: [], error: String(err) }, { status: 502 });
  }
}
