import { NextRequest, NextResponse } from "next/server";
import { conversations } from "@/lib/conversations";
import { messageCreateSchema, uuidSchema } from "@/lib/conversation-contracts";
import { readValidatedJson } from "@/lib/api-contracts";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Context) {
  const id = uuidSchema.safeParse((await ctx.params).id);
  if (!id.success) return NextResponse.json({ error: "Invalid session id." }, { status: 400 });
  const parsed = await readValidatedJson(req, messageCreateSchema);
  if (!parsed.ok) return parsed.response;
  const repo = conversations();
  const session = repo.getSession(id.data);
  if (!session) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  const existed = session.messages.some((message) => message.id === parsed.data.id);
  const message = repo.addMessage({ ...parsed.data, sessionId: id.data });
  return NextResponse.json({ message }, { status: existed ? 200 : 201 });
}

export async function DELETE(_req: NextRequest, ctx: Context) {
  const id = uuidSchema.safeParse((await ctx.params).id);
  if (!id.success) return NextResponse.json({ error: "Invalid session id." }, { status: 400 });
  const repo = conversations();
  if (!repo.getSession(id.data)) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  return NextResponse.json({ deleted: repo.clearMessages(id.data) });
}
