import { NextRequest, NextResponse } from "next/server";
import { readSettings, writeSettings, type AppSettings } from "@/lib/settings";

export const runtime = "nodejs";

// GET /api/settings — app settings (system prompts + default).
export async function GET() {
  return NextResponse.json(readSettings());
}

// POST /api/settings — replace settings.
export async function POST(req: NextRequest) {
  const body = (await req.json()) as AppSettings;
  const next: AppSettings = {
    systemPrompts: Array.isArray(body.systemPrompts) ? body.systemPrompts.filter((p) => p?.name) : [],
    defaultPromptName: body.defaultPromptName,
  };
  writeSettings(next);
  return NextResponse.json(next);
}
