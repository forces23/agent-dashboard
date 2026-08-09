import { NextResponse } from "next/server";
import { usageMetrics } from "@/lib/costlog";

export const runtime = "nodejs";

// GET /api/usage — full usage metrics. Keeps spendUsd/limitUsd at top level for
// any simple consumer; `metrics` has the breakdowns for the Metrics page.
export async function GET() {
  const m = usageMetrics();
  return NextResponse.json({
    month: m.month,
    spendUsd: Number(m.monthly.cost.toFixed(4)),
    limitUsd: m.limitUsd,
    metrics: m,
  });
}
