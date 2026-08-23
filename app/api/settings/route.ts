import { NextRequest, NextResponse } from "next/server";
import { readSettings, writeSettings, type AppSettings } from "@/lib/settings";
import { readValidatedJson, settingsRequestSchema } from "@/lib/api-contracts";

export const runtime = "nodejs";

// GET /api/settings — app settings (system prompts + default).
export async function GET() {
  return NextResponse.json(readSettings());
}

// POST /api/settings — replace settings.
export async function POST(req: NextRequest) {
  const parsed = await readValidatedJson(req, settingsRequestSchema);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;
  const next: AppSettings = {
    systemPrompts: Array.isArray(body.systemPrompts) ? body.systemPrompts.filter((p) => p?.name) : [],
    defaultPromptName: body.defaultPromptName,
  };
  writeSettings(next);
  return NextResponse.json(next);
}
