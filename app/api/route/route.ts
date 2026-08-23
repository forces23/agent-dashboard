import { NextRequest, NextResponse } from "next/server";
import { classify } from "@/lib/router";
import { readValidatedJson, routeRequestSchema } from "@/lib/api-contracts";
import { errorCode, errorMessage } from "@/lib/runtime-control";

// POST /api/route { prompt } -> { category }
// Exposed separately so the UI can show "routing to: code" before sending.
export async function POST(req: NextRequest) {
  const parsed = await readValidatedJson(req, routeRequestSchema);
  if (!parsed.ok) return parsed.response;
  try {
    return NextResponse.json({ category: await classify(parsed.data.prompt, req.signal) });
  } catch (error) {
    const code = errorCode(error);
    return NextResponse.json({ error: errorMessage(error), code }, { status: code === "aborted" ? 499 : code === "timeout" ? 504 : 502 });
  }
}
