import { NextRequest, NextResponse } from "next/server";
import { chat } from "@/lib/openrouter";
import { resolve, classify, escalate } from "@/lib/router";
import { isLocal, localChat } from "@/lib/local";
import { contextFor } from "@/lib/vault";
import { logUsage, overLimit } from "@/lib/costlog";

// POST /api/chat  { messages, category?, model?, topic? }
// - category omitted -> Tier 2 classifier picks one
// - model provided   -> manual override wins, and disables escalation
// - vault context for `topic` is prepended as a system message
export async function POST(req: NextRequest) {
  if (overLimit()) {
    return NextResponse.json({ error: "Monthly spend limit reached. Raise MONTHLY_SPEND_LIMIT or wait." }, { status: 429 });
  }
  const { messages, category, model, topic } = await req.json();

  // Only classify when nothing is specified. An explicit model (workspace picked
  // one) shouldn't pay for a classifier round-trip — label it "direct".
  const cat = category ?? (model ? "direct" : await classify(messages.at(-1)?.content ?? ""));
  const route = resolve(cat);
  if (!model && !route.model) {
    return NextResponse.json({ error: `Category "${cat}" routes to a tool, not a chat model. Use /api/jobs/*.` }, { status: 400 });
  }

  const ctx = contextFor(topic);
  const finalMessages = ctx
    ? [{ role: "system", content: `Context from the memory vault:\n${ctx}` }, ...messages]
    : messages;

  // Escalation ladder (Layer 3): auto-routed jobs start on the cheap model and
  // re-run one rung up on a retryable failure. A manual `model` override is a
  // deliberate choice, so it runs once with no escalation.
  let curCat = cat;
  let curModel = model ?? route.model!;
  const tried: string[] = [];
  let lastStatus = 502;
  let lastBody: unknown = { error: "No routed model produced a response." };

  while (true) {
    tried.push(curModel);
    // Local models go to your LAN box (free); everything else to OpenRouter.
    const upstream = isLocal(curModel)
      ? await localChat(curModel, finalMessages)
      : await chat(curModel, finalMessages);
    const data = await upstream.json().catch(() => null);

    // Log whatever usage the provider reported, even on a partial failure — the
    // spend ledger must not have blind spots (this is why classify() is cheap).
    const usage = (data as { usage?: Record<string, number> } | null)?.usage;
    if (usage) {
      logUsage({
        ts: new Date().toISOString(),
        model: curModel,
        category: curCat,
        promptTokens: usage.prompt_tokens ?? 0,
        completionTokens: usage.completion_tokens ?? 0,
        costUsd: usage.cost ?? 0,
      });
    }

    const content = (data as { choices?: { message?: { content?: string } }[] } | null)
      ?.choices?.[0]?.message?.content;
    if (upstream.ok && content) {
      return NextResponse.json({ category: curCat, model: curModel, escalated: tried.length > 1, tried, ...(data as object) });
    }

    lastStatus = upstream.ok ? 502 : upstream.status;
    lastBody = data ?? { error: `Upstream returned ${upstream.status} with no body.` };

    // Only escalate on failures a stronger model could plausibly fix: provider
    // 5xx or an empty answer. A 4xx (bad request, 402 out-of-credit, 429 rate
    // limit) escalating to a pricier model would just burn money — propagate it.
    const retryable = upstream.status >= 500 || (upstream.ok && !content);
    const next = !model && retryable ? escalate(curCat) : null;
    if (!next) break;
    const nextRoute = resolve(next);
    if (!nextRoute.model) break;
    curCat = next;
    curModel = nextRoute.model;
  }

  return NextResponse.json(
    { error: "All routed models failed.", tried, upstream: lastBody },
    { status: lastStatus >= 400 ? lastStatus : 502 },
  );
}
