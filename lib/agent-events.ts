export type AgentEvent =
  | { type: "model"; model: string; category?: string; attempt: number }
  | { type: "capabilities"; model: string; tools: string[]; mcpServers: { name: string; status?: string }[]; plugins: { name: string }[] }
  | { type: "retry"; from: string; to: string; reason: string; attempt: number }
  | { type: "text"; text: string }
  | { type: "tool-call"; tool: string; args: unknown }
  | { type: "tool-result"; tool: string; sources?: unknown[]; images?: string[] }
  | { type: "result"; tokens: number; text?: string; sessionId?: string; costUsd?: number }
  | { type: "fatal"; error: string; code?: "aborted" | "timeout" | "provider" | "internal" }
  | { type: "done"; reason: "complete" | "aborted" | "error" };

export function encodeSse(event: AgentEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

export function completeStreamedMessage({ text, reason, fatal }: {
  text: string;
  reason: "complete" | "aborted" | "error";
  fatal?: string | null;
}): { content: string | null; status?: "error" | "aborted" } {
  if (reason === "aborted") {
    return { content: text ? `${text}\n\n[Stopped by user.]` : "[Stopped by user.]", status: "aborted" };
  }
  if (reason === "error" || fatal) {
    const message = fatal || "Runtime failed.";
    return { content: `${text}${text ? "\n\n" : ""}[Run failed: ${message}]`, status: "error" };
  }
  return { content: text || "(no output)" };
}

export function claudeExitReason(failed: boolean, code: number | null, sawResult: boolean): "complete" | "error" {
  return !failed && code === 0 && sawResult ? "complete" : "error";
}

function namedEntries(value: unknown): { name: string; status?: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (typeof entry === "string") return [{ name: entry }];
    if (!entry || typeof entry !== "object") return [];
    const item = entry as Record<string, unknown>;
    if (typeof item.name !== "string") return [];
    return [{ name: item.name, ...(typeof item.status === "string" ? { status: item.status } : {}) }];
  });
}

export function normalizeClaudeEvent(raw: unknown): AgentEvent[] {
  if (!raw || typeof raw !== "object") return [];
  const value = raw as Record<string, unknown>;
  if (value.type === "system" && value.subtype === "init") {
    return [{
      type: "capabilities",
      model: typeof value.model === "string" ? value.model : "claude",
      tools: Array.isArray(value.tools) ? value.tools.filter((item): item is string => typeof item === "string") : [],
      mcpServers: namedEntries(value.mcp_servers),
      plugins: namedEntries(value.plugins).map(({ name }) => ({ name })),
    }];
  }
  if (value.type === "stream_event") {
    const event = value.event as Record<string, unknown> | undefined;
    const delta = event?.delta as Record<string, unknown> | undefined;
    if (event?.type === "content_block_delta" && delta?.type === "text_delta" && typeof delta.text === "string") return [{ type: "text", text: delta.text }];
  }
  if (value.type === "assistant") {
    const message = value.message as { content?: unknown[] } | undefined;
    const events: AgentEvent[] = [];
    for (const block of message?.content ?? []) {
      if (!block || typeof block !== "object") continue;
      const item = block as Record<string, unknown>;
      if (item.type === "tool_use" && typeof item.name === "string") events.push({ type: "tool-call", tool: item.name, args: item.input });
    }
    return events;
  }
  if (value.type === "result") {
    if (value.is_error === true) {
      return [{ type: "fatal", code: "provider", error: typeof value.result === "string" ? value.result : "Claude CLI failed." }];
    }
    const usage = value.usage as Record<string, unknown> | undefined;
    return [{
      type: "result",
      tokens: typeof usage?.output_tokens === "number" ? usage.output_tokens : 0,
      ...(typeof value.result === "string" ? { text: value.result } : {}),
      ...(typeof value.session_id === "string" ? { sessionId: value.session_id } : {}),
      ...(typeof value.total_cost_usd === "number" ? { costUsd: value.total_cost_usd } : {}),
    }];
  }
  return [];
}

function parseFrame<T>(frame: string): T | null {
  const data = frame
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
  if (!data) return null;
  try { return JSON.parse(data) as T; }
  catch { throw new Error("Invalid SSE event JSON"); }
}

export async function* decodeSse<T = AgentEvent>(stream: ReadableStream<Uint8Array>): AsyncGenerator<T> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let separator: RegExpExecArray | null;
      while ((separator = /\r?\n\r?\n/.exec(buffer))) {
        const boundary = separator.index;
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + separator[0].length);
        const event = parseFrame<T>(frame);
        if (event) yield event;
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      const event = parseFrame<T>(buffer);
      if (event) yield event;
    }
  } finally {
    reader.releaseLock();
  }
}
