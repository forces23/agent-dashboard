import { NextResponse } from "next/server";
import { listModels } from "@/lib/openrouter";

// GET /api/models — feeds the sidebar model picker. New OpenRouter models
// appear here automatically, no code changes needed.
export async function GET() {
  try {
    const data = await listModels();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }
}
