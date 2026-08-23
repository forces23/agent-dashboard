import { NextRequest, NextResponse } from "next/server";
import { conversations } from "@/lib/conversations";
import { sessionUpdateSchema, uuidSchema } from "@/lib/conversation-contracts";
import { readValidatedJson } from "@/lib/api-contracts";
import { resolveAllowedPath } from "@/lib/filesystem-security";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

async function idFrom(ctx: Context) {
  const parsed = uuidSchema.safeParse((await ctx.params).id);
  return parsed.success ? parsed.data : null;
}

export async function GET(_req: NextRequest, ctx: Context) {
  const id = await idFrom(ctx);
  if (!id) return NextResponse.json({ error: "Invalid session id." }, { status: 400 });
  const session = conversations().getSession(id);
  return session ? NextResponse.json({ session }, { headers: { "Cache-Control": "private, no-store" } }) : NextResponse.json({ error: "Session not found." }, { status: 404 });
}

export async function PATCH(req: NextRequest, ctx: Context) {
  const id = await idFrom(ctx);
  if (!id) return NextResponse.json({ error: "Invalid session id." }, { status: 400 });
  const parsed = await readValidatedJson(req, sessionUpdateSchema);
  if (!parsed.ok) return parsed.response;
  if (typeof parsed.data.folder === "string" && !resolveAllowedPath(parsed.data.folder)) return NextResponse.json({ error: "folder is outside AGENT_OS_ALLOWED_ROOTS" }, { status: 403 });
  const session = conversations().updateSession(id, parsed.data);
  return session ? NextResponse.json({ session }) : NextResponse.json({ error: "Session not found." }, { status: 404 });
}

export async function DELETE(_req: NextRequest, ctx: Context) {
  const id = await idFrom(ctx);
  if (!id) return NextResponse.json({ error: "Invalid session id." }, { status: 400 });
  if (!conversations().getSession(id)) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  conversations().deleteSession(id);
  return NextResponse.json({ ok: true });
}
