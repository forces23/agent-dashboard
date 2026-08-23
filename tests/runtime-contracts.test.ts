import { describe, expect, it } from "vitest";
import {
  agentRequestSchema,
  claudeRequestSchema,
  imageRequestSchema,
  parseRequest,
  readValidatedJson,
  routingRequestSchema,
} from "../lib/api-contracts";
import { claudeExitReason, completeStreamedMessage, decodeSse, encodeSse, normalizeClaudeEvent, type AgentEvent } from "../lib/agent-events";

describe("public API request contracts", () => {
  it("accepts a valid canonical agent request and rejects unknown or malformed fields", () => {
    expect(parseRequest(agentRequestSchema, {
      messages: [{ role: "user", content: "hello" }],
      model: "anthropic/claude-sonnet-4.6",
    }).success).toBe(true);
    expect(parseRequest(agentRequestSchema, { messages: [{ role: "root", content: "hello" }] }).success).toBe(false);
    expect(parseRequest(agentRequestSchema, { messages: [{ role: "user", content: "hi" }], extra: true }).success).toBe(false);
    expect(parseRequest(agentRequestSchema, { messages: [{ role: "user", content: "hi" }], conversationId: "11111111-1111-4111-8111-111111111111" }).success).toBe(false);
    expect(parseRequest(agentRequestSchema, { messages: [{ role: "user", content: "hi" }], conversationId: "11111111-1111-4111-8111-111111111111", userMessageId: "22222222-2222-4222-8222-222222222222", assistantMessageId: "33333333-3333-4333-8333-333333333333" }).success).toBe(true);
  });

  it("constrains privileged and spending route payloads", () => {
    expect(parseRequest(claudeRequestSchema, { prompt: "hello", permissionMode: "plan", stream: true }).success).toBe(true);
    expect(parseRequest(claudeRequestSchema, { prompt: "hello", permissionMode: "unrestricted" }).success).toBe(false);
    expect(parseRequest(imageRequestSchema, { prompt: "draw", images: ["/media/a.png"], aspect: "16:9" }).success).toBe(true);
    expect(parseRequest(imageRequestSchema, { prompt: "draw", images: "not-an-array" }).success).toBe(false);
    expect(parseRequest(routingRequestSchema, { category: "quick", model: "x/y", pin: true }).success).toBe(true);
    expect(parseRequest(routingRequestSchema, { category: "../quick" }).success).toBe(false);
  });

  it("returns a consistent 400 response for malformed JSON", async () => {
    const result = await readValidatedJson(
      new Request("http://localhost/api/agent", { method: "POST", body: "{" }),
      agentRequestSchema,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(400);
      await expect(result.response.json()).resolves.toEqual({ error: "Invalid JSON request body." });
    }
  });
});

describe("typed SSE contract", () => {
  it("round-trips fragmented SSE frames and ignores comments", async () => {
    const events: AgentEvent[] = [
      { type: "model", model: "test/model", category: "quick", attempt: 1 },
      { type: "text", text: "hello" },
      { type: "done", reason: "complete" },
    ];
    const text = `: heartbeat\n\n${events.map(encodeSse).join("")}`;
    const bytes = new TextEncoder().encode(text);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, 17));
        controller.enqueue(bytes.slice(17, 54));
        controller.enqueue(bytes.slice(54));
        controller.close();
      },
    });
    const received: AgentEvent[] = [];
    for await (const event of decodeSse<AgentEvent>(stream)) received.push(event);
    expect(received).toEqual(events);
  });

  it("reports malformed event JSON rather than silently accepting it", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("data: {broken}\n\n"));
        controller.close();
      },
    });
    await expect(async () => {
      for await (const _event of decodeSse(stream)) { /* consume */ }
    }).rejects.toThrow("Invalid SSE event JSON");
  });

  it("decodes CRLF frame separators fragmented across chunks", async () => {
    const chunks = [
      'data: {"type":"text","text":"hello"}\r',
      '\n\r',
      '\ndata: {"type":"done","reason":"complete"}\r\n\r',
      '\n',
    ];
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
        controller.close();
      },
    });
    const events: AgentEvent[] = [];
    for await (const event of decodeSse<AgentEvent>(stream)) events.push(event);
    expect(events).toEqual([{ type: "text", text: "hello" }, { type: "done", reason: "complete" }]);
  });

  it("normalizes Claude CLI output into the canonical event contract", () => {
    expect(normalizeClaudeEvent({ type: "system", subtype: "init", model: "sonnet", tools: ["Read"], mcp_servers: [] })).toEqual([
      { type: "capabilities", model: "sonnet", tools: ["Read"], mcpServers: [], plugins: [] },
    ]);
    expect(normalizeClaudeEvent({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text: "hi" } } })).toEqual([
      { type: "text", text: "hi" },
    ]);
    expect(normalizeClaudeEvent({ type: "result", result: "done", session_id: "abc", total_cost_usd: 0.1, usage: { output_tokens: 12 } })).toEqual([
      { type: "result", tokens: 12, text: "done", sessionId: "abc", costUsd: 0.1 },
    ]);
    expect(normalizeClaudeEvent({ type: "result", is_error: true, result: "CLI failed" })).toEqual([
      { type: "fatal", code: "provider", error: "CLI failed" },
    ]);
  });

  it("normalizes string capability names into typed entries", () => {
    expect(normalizeClaudeEvent({ type: "system", subtype: "init", mcp_servers: ["filesystem"], plugins: ["memory"] })).toEqual([{
      type: "capabilities",
      model: "claude",
      mcpServers: [{ name: "filesystem" }],
      tools: [],
      plugins: [{ name: "memory" }],
    }]);
  });

  it("never presents failed or aborted streams as successful no-output replies", () => {
    expect(completeStreamedMessage({ text: "", reason: "error", fatal: "provider timed out" })).toEqual({
      content: "[Run failed: provider timed out]",
      status: "error",
    });
    expect(completeStreamedMessage({ text: "partial", reason: "error", fatal: "provider failed" })).toEqual({
      content: "partial\n\n[Run failed: provider failed]",
      status: "error",
    });
    expect(completeStreamedMessage({ text: "", reason: "aborted" })).toEqual({ content: "[Stopped by user.]", status: "aborted" });
    expect(completeStreamedMessage({ text: "partial", reason: "aborted" })).toEqual({
      content: "partial\n\n[Stopped by user.]",
      status: "aborted",
    });
  });

  it("treats non-zero Claude process exits as failures", () => {
    expect(claudeExitReason(false, 0, true)).toBe("complete");
    expect(claudeExitReason(true, 0, true)).toBe("error");
    expect(claudeExitReason(false, 1, true)).toBe("error");
    expect(claudeExitReason(false, null, true)).toBe("error");
    expect(claudeExitReason(false, 0, false)).toBe("error");
  });
});
