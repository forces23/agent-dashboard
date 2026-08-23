import { NextRequest, NextResponse } from "next/server";
import { conversations } from "@/lib/conversations";
import { sessionCreateSchema } from "@/lib/conversation-contracts";
import { readValidatedJson } from "@/lib/api-contracts";
import { resolveAllowedPath } from "@/lib/filesystem-security";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("query")?.trim();
  if (query) {
    if (query.length > 500) return NextResponse.json({ error: "Search query is too long." }, { status: 400 });
    return NextResponse.json({ results: conversations().search(query) }, { headers: { "Cache-Control": "private, no-store" } });
  }
  return NextResponse.json({ sessions: conversations().listSessions() }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: NextRequest) {
  const parsed = await readValidatedJson(req, sessionCreateSchema);
  if (!parsed.ok) return parsed.response;
  if (parsed.data.folder && !resolveAllowedPath(parsed.data.folder)) return NextResponse.json({ error: "folder is outside AGENT_OS_ALLOWED_ROOTS" }, { status: 403 });
  const existed = conversations().getSession(parsed.data.id);
  const session = conversations().createSession(parsed.data);
  return NextResponse.json({ session }, { status: existed ? 200 : 201 });
}
