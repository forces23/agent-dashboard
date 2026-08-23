import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { openConversationRepository } from "../lib/conversations";

const dir = mkdtempSync(join(tmpdir(), "agentos-agent-persistence-"));
process.env.AGENT_OS_DB_PATH = join(dir, "sessions.sqlite");

vi.mock("../lib/costlog", async (original) => ({ ...(await original<typeof import("../lib/costlog")>()), overLimit: () => false }));
vi.mock("../lib/router", () => ({
  classify: vi.fn(async () => { throw new Error("classifier unavailable"); }),
  resolve: vi.fn(() => ({ model: "test/model" })),
}));

describe("agent preflight persistence", () => {
  beforeAll(() => {
    const repo = openConversationRepository(process.env.AGENT_OS_DB_PATH!);
    repo.createSession({ id: "11111111-1111-4111-8111-111111111111", title: "Durable", target: { kind: "auto" } });
    repo.close();
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("persists the user turn and an honest assistant failure when classification fails", async () => {
    const { POST } = await import("../app/api/agent/route");
    const response = await POST(new NextRequest("http://localhost/api/agent", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "user", content: "route this" }],
        conversationId: "11111111-1111-4111-8111-111111111111",
        userMessageId: "22222222-2222-4222-8222-222222222222",
        assistantMessageId: "33333333-3333-4333-8333-333333333333",
      }),
    }));
    expect(response.status).toBe(502);
    const repo = openConversationRepository(process.env.AGENT_OS_DB_PATH!);
    expect(repo.getSession("11111111-1111-4111-8111-111111111111")?.messages).toEqual([
      expect.objectContaining({ id: "22222222-2222-4222-8222-222222222222", role: "user", content: "route this" }),
      expect.objectContaining({ id: "33333333-3333-4333-8333-333333333333", role: "assistant", status: "error" }),
    ]);
    repo.close();
  });

  it("persists both sides of a rejected workspace preflight", async () => {
    const { POST } = await import("../app/api/agent/route");
    const response = await POST(new NextRequest("http://localhost/api/agent", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "unsafe workspace" }], model: "test/model", folder: "/definitely-outside-agent-os-roots", conversationId: "11111111-1111-4111-8111-111111111111", userMessageId: "44444444-4444-4444-8444-444444444444", assistantMessageId: "55555555-5555-4555-8555-555555555555" }),
    }));
    expect(response.status).toBe(403);
    const repo = openConversationRepository(process.env.AGENT_OS_DB_PATH!);
    expect(repo.getSession("11111111-1111-4111-8111-111111111111")?.messages.slice(-2)).toEqual([
      expect.objectContaining({ id: "44444444-4444-4444-8444-444444444444", role: "user" }),
      expect.objectContaining({ id: "55555555-5555-4555-8555-555555555555", role: "assistant", status: "error" }),
    ]);
    repo.close();
  });
});
