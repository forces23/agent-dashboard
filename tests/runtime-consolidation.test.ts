import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");

describe("Phase 2 runtime consolidation", () => {
  it("has no legacy /api/chat execution route", () => {
    expect(existsSync(join(root, "app/api/chat/route.ts"))).toBe(false);
  });

  it("has no unused agent-driver routing role", () => {
    const routing = readFileSync(join(root, "config/routing.yaml"), "utf8");
    expect(routing).not.toContain("agent-driver:");
  });

  it("routes workspace model execution only through the canonical endpoint", () => {
    const sessionView = readFileSync(join(root, "components/SessionView.tsx"), "utf8");
    expect(sessionView).toContain('fetch("/api/agent"');
    expect(sessionView).not.toContain("/api/chat");
  });

  it("propagates cancellation into MCP discovery and tool calls", () => {
    const tools = readFileSync(join(root, "lib/tools.ts"), "utf8");
    expect(tools).toContain("client.listTools(undefined, { signal");
    expect(tools).toContain("const res = await c.callTool(");
    expect(tools).toContain("{ signal: abortSignal");
  });

  it("requires a real Claude result, terminates its process group, and cancels standalone routing", () => {
    const claude = readFileSync(join(root, "app/api/claude/route.ts"), "utf8");
    const route = readFileSync(join(root, "app/api/route/route.ts"), "utf8");
    expect(claude).toContain("sawResult");
    expect(claude).toContain("process.kill(-child.pid");
    expect(claude).not.toContain("if (child.exitCode === null && child.signalCode === null) signalTree");
    expect(route).toContain("classify(parsed.data.prompt, req.signal)");
  });

  it("aborts an active run before deleting its session", () => {
    const provider = readFileSync(join(root, "components/SessionsProvider.tsx"), "utf8");
    expect(provider).toMatch(/function removeSession[\s\S]*?abortRun\(id\);[\s\S]*?endRun\(id\);/);
  });

  it("keeps the durable Claude transcript when compacting context", () => {
    const source = readFileSync(join(root, "components/ClaudeChat.tsx"), "utf8");
    expect(source).toContain("messages: [...s.messages");
    expect(source).toContain('role: "summary", status: "compacted"');
    expect(source).not.toContain('messages: [{ role: "assistant", content: `**Context compacted.**');
  });

  it("serializes destructive message persistence before a subsequent run starts", () => {
    const provider = readFileSync(join(root, "components/SessionsProvider.tsx"), "utf8");
    const generic = readFileSync(join(root, "components/SessionView.tsx"), "utf8");
    const claude = readFileSync(join(root, "components/ClaudeChat.tsx"), "utf8");
    expect(provider).toContain("persistenceQueue");
    expect(provider).toContain("const persisted = previous.then(async () =>");
    expect(generic).toMatch(/await onUpdate\([\s\S]*?fetch\("\/api\/agent"/);
    expect(claude).toMatch(/await onUpdate\([\s\S]*?fetch\("\/api\/claude"/);
  });

  it("persists streaming provider timeouts as timeout terminal states", () => {
    const agent = readFileSync(join(root, "lib/agent.ts"), "utf8");
    const claude = readFileSync(join(root, "app/api/claude/route.ts"), "utf8");
    expect(agent).toContain('timedOut ? "timeout" : "error"');
    expect(claude).toContain('timedOut ? "timeout" : "error"');
  });
});
