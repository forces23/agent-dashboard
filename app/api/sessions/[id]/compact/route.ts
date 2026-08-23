import { NextRequest, NextResponse } from "next/server";
import { conversations } from "@/lib/conversations";
import { compactRequestSchema, uuidSchema } from "@/lib/conversation-contracts";
import { readValidatedJson } from "@/lib/api-contracts";
import { buildExtractiveSummary, estimateTokens } from "@/lib/context-planner";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Context) {
  const id = uuidSchema.safeParse((await ctx.params).id);
  if (!id.success) return NextResponse.json({ error: "Invalid session id." }, { status: 400 });
  const parsed = await readValidatedJson(req, compactRequestSchema);
  if (!parsed.ok) return parsed.response;
  const repo = conversations();
  const session = repo.getSession(id.data);
  if (!session) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  const originals = session.messages.filter((message) => message.role !== "summary");
  if (originals.length <= parsed.data.keepRecent) return NextResponse.json({ error: "Not enough older messages to compact." }, { status: 409 });
  const older = originals.slice(0, -parsed.data.keepRecent);
  const content = buildExtractiveSummary(older, Math.min(12_000, session.contextBudgetTokens));
  const summary = repo.addCompaction({
    id: crypto.randomUUID(), sessionId: session.id, summaryMessageId: crypto.randomUUID(), content,
    firstOrdinal: older[0].ordinal, lastOrdinal: older.at(-1)!.ordinal,
    sourceTokenEstimate: older.reduce((sum, message) => sum + estimateTokens(message.content), 0),
    summaryTokenEstimate: estimateTokens(content), model: "extractive-v1",
  });
  return NextResponse.json({ summary, session: repo.getSession(session.id) });
}
