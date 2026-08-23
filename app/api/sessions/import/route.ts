import { NextRequest, NextResponse } from "next/server";
import { conversations } from "@/lib/conversations";
import { conversationImportSchema } from "@/lib/conversation-contracts";
import { readValidatedJson } from "@/lib/api-contracts";
import { resolveAllowedPath } from "@/lib/filesystem-security";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const parsed = await readValidatedJson(req, conversationImportSchema, { maxBytes: 25 * 1024 * 1024 });
  if (!parsed.ok) return parsed.response;
  for (const session of parsed.data.sessions) {
    if (session.folder && !resolveAllowedPath(session.folder)) return NextResponse.json({ error: `Imported folder is outside AGENT_OS_ALLOWED_ROOTS: ${session.id}` }, { status: 403 });
  }
  try {
    return NextResponse.json({ result: conversations().importBundle(parsed.data) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Import failed." }, { status: 400 });
  }
}
