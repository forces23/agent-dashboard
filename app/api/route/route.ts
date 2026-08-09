import { NextRequest, NextResponse } from "next/server";
import { classify } from "@/lib/router";

// POST /api/route { prompt } -> { category }
// Exposed separately so the UI can show "routing to: code" before sending.
export async function POST(req: NextRequest) {
  const { prompt } = await req.json();
  return NextResponse.json({ category: await classify(prompt) });
}
