import { NextRequest, NextResponse } from "next/server";
import { conversations } from "@/lib/conversations";
import { uuidSchema } from "@/lib/conversation-contracts";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Context) {
  const id = uuidSchema.safeParse((await ctx.params).id);
  if (!id.success) return NextResponse.json({ error: "Invalid session id." }, { status: 400 });
  try {
    const bundle = conversations().exportSession(id.data);
    return NextResponse.json(bundle, { headers: { "Content-Disposition": `attachment; filename="agent-os-session-${id.data}.json"`, "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }
}
