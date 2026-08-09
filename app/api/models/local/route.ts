import { NextResponse } from "next/server";

export const runtime = "nodejs";

const BASE = (process.env.LOCAL_AI_BASE_URL ?? process.env.OLLAMA_BASE_URL ?? "http://localhost:11434").replace(/\/$/, "");

// GET /api/models/local — installed Ollama models, for the workspace dropdown.
// You can run several at once, so this just lists whatever `ollama` has pulled.
export async function GET() {
  try {
    const res = await fetch(`${BASE}/api/tags`, { cache: "no-store" });
    if (!res.ok) return NextResponse.json({ models: [] });
    const data = await res.json();
    const models = (data?.models ?? []).map((m: { name: string }) => m.name);
    return NextResponse.json({ models });
  } catch {
    return NextResponse.json({ models: [] }); // Ollama down / not installed
  }
}
