import { NextResponse } from "next/server";
import { uuidSchema } from "@/lib/conversation-contracts";
import { conversations } from "@/lib/conversations";
import { sessionUsage } from "@/lib/costlog";
import { estimateTokens } from "@/lib/context-planner";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Context) {
  const id = uuidSchema.safeParse((await ctx.params).id);
  if (!id.success) return NextResponse.json({ error: "Invalid session id." }, { status: 400 });
  const repo = conversations();
  const session = repo.getSession(id.data);
  if (!session) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  const contextEstimatedTokens = repo.contextMessages(id.data).reduce((sum, message) => sum + estimateTokens(message.content), 0);
  return NextResponse.json({ ...sessionUsage(id.data), contextEstimatedTokens, contextBudgetTokens: session.contextBudgetTokens }, { headers: { "Cache-Control": "private, no-store" } });
}
