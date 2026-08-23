import { NextRequest } from "next/server";
import { agentStream } from "@/lib/agent";
import { overLimit } from "@/lib/costlog";
import { classify, resolve } from "@/lib/router";
import { resolveAllowedPath } from "@/lib/filesystem-security";
import { agentRequestSchema, readValidatedJson } from "@/lib/api-contracts";
import { errorCode, errorMessage } from "@/lib/runtime-control";
import { conversations } from "@/lib/conversations";
import { planContext } from "@/lib/context-planner";
import { priceOf } from "@/lib/pricing";

export const runtime = "nodejs";
export const maxDuration = 300;

function json(o: unknown, status: number) {
  return new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
}

// POST /api/agent  { messages, model?, topic?, folder? }
// Unified tool-using runtime for any (non-subscription) model. SSE stream.
export async function POST(req: NextRequest) {
  const parsed = await readValidatedJson(req, agentRequestSchema);
  if (!parsed.ok) return parsed.response;
  const { model, topic, folder, conversationId, userMessageId, assistantMessageId } = parsed.data;
  let messages = parsed.data.messages;
  const repo = conversationId ? conversations() : null;
  if (conversationId && userMessageId && assistantMessageId) {
    const session = repo!.getSession(conversationId);
    if (!session) return json({ error: "Conversation not found." }, 404);
    const latest = parsed.data.messages.at(-1);
    if (latest?.role !== "user") return json({ error: "Durable runs must end with a user message." }, 400);
    if (!session.messages.some((message) => message.id === userMessageId)) {
      repo!.addMessage({ id: userMessageId, sessionId: conversationId, role: "user", content: latest.content });
    }
  }
  const persistPreflightFailure = (content: string, status: "error" | "aborted" | "timeout" = "error") => {
    if (conversationId && assistantMessageId) repo!.addMessage({ id: assistantMessageId, sessionId: conversationId, role: "assistant", content, status });
  };
  let safeFolder: string | undefined;
  if (folder) {
    const allowed = resolveAllowedPath(folder);
    if (!allowed) {
      persistPreflightFailure("[Run failed: workspace folder is outside AGENT_OS_ALLOWED_ROOTS.]", "error");
      return json({ error: "folder is outside AGENT_OS_ALLOWED_ROOTS" }, 403);
    }
    safeFolder = allowed;
  }
  if (overLimit()) {
    persistPreflightFailure("[Run failed: monthly spend limit reached.]", "error");
    return json({ error: "Monthly spend limit reached. Raise MONTHLY_SPEND_LIMIT or wait." }, 429);
  }
  let modelId = model as string | undefined;
  let category: string | undefined;
  if (!modelId) {
    let cat: string;
    try { cat = await classify(messages.at(-1)?.content ?? "", req.signal); }
    catch (error) {
      const code = errorCode(error);
      persistPreflightFailure(`[Run ${code === "timeout" ? "timed out" : code === "aborted" ? "stopped" : "failed"} during routing: ${errorMessage(error)}]`, code === "timeout" ? "timeout" : code === "aborted" ? "aborted" : "error");
      return json({ error: errorMessage(error), code }, code === "timeout" ? 504 : code === "aborted" ? 499 : 502);
    }
    category = cat;
    // A category with no `model` (e.g. one that only named a tool) must not kill
    // the request — fall back to the default rather than 400ing the user.
    modelId = resolve(cat).model ?? resolve(undefined).model;
  }
  if (!modelId) {
    persistPreflightFailure("[Run failed: no chat model could be resolved.]", "error");
    return json({ error: "No chat model resolved for this request." }, 400);
  }
  if (conversationId && userMessageId && assistantMessageId) {
    const durable = repo!.getSession(conversationId);
    const durableMessages = repo!.contextMessages(conversationId).map((message) => ({
      role: message.role === "summary" ? "system" as const : message.role === "system" ? "system" as const : message.role,
      content: message.content,
    }));
    const configuredBudget = durable?.contextBudgetTokens ?? 64_000;
    const modelLimit = priceOf(modelId.replace(/^anthropic-direct\//, "anthropic/"))?.context || configuredBudget;
    const effectiveBudget = Math.min(configuredBudget, modelLimit);
    messages = planContext(durableMessages, effectiveBudget, Math.min(8_000, Math.floor(effectiveBudget / 4))).messages;
  }

  const stream = await agentStream({
    model: modelId, category, messages, topic, folder: safeFolder, signal: req.signal, manualModel: !!model,
    sessionId: conversationId, runId: assistantMessageId,
    ...(conversationId && assistantMessageId ? { onTerminal: (terminal: { text: string; status?: "error" | "aborted" | "timeout"; model: string; category?: string; sources: { title: string; url: string }[]; images: string[] }) => {
      repo!.addMessage({ id: assistantMessageId, sessionId: conversationId, role: "assistant", content: terminal.text, status: terminal.status, sources: terminal.sources, images: terminal.images, model: terminal.model, category: terminal.category });
    } } : {}),
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" } });
}
