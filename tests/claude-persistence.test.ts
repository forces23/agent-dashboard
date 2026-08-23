import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { openConversationRepository } from "../lib/conversations";

const dir = mkdtempSync(join(tmpdir(), "agentos-claude-persistence-"));
process.env.AGENT_OS_DB_PATH = join(dir, "sessions.sqlite");

describe("Claude preflight persistence", () => {
  beforeAll(() => {
    const repo = openConversationRepository(process.env.AGENT_OS_DB_PATH!);
    repo.createSession({ id: "11111111-1111-4111-8111-111111111111", title: "Claude", target: { kind: "subscription" } });
    repo.close();
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("persists an honest terminal state when cwd validation rejects the run", async () => {
    const { POST } = await import("../app/api/claude/route");
    const response = await POST(new NextRequest("http://localhost/api/claude", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt: "hello", cwd: "/definitely-missing-agent-os-folder", stream: true, conversationId: "11111111-1111-4111-8111-111111111111", userMessageId: "22222222-2222-4222-8222-222222222222", assistantMessageId: "33333333-3333-4333-8333-333333333333" }),
    }));
    expect(response.status).toBe(400);
    const repo = openConversationRepository(process.env.AGENT_OS_DB_PATH!);
    expect(repo.getSession("11111111-1111-4111-8111-111111111111")?.messages).toEqual([
      expect.objectContaining({ id: "22222222-2222-4222-8222-222222222222", role: "user" }),
      expect.objectContaining({ id: "33333333-3333-4333-8333-333333333333", role: "assistant", status: "error" }),
    ]);
    repo.close();
  });
});
