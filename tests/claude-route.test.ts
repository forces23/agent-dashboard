import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { homedir } from "os";
import { NextRequest } from "next/server";
import { POST } from "../app/api/claude/route";

const originalAllowedRoots = process.env.AGENT_OS_ALLOWED_ROOTS;

describe("Claude route argument boundary", () => {
  beforeEach(() => {
    process.env.AGENT_OS_ALLOWED_ROOTS = homedir();
  });

  afterEach(() => {
    if (originalAllowedRoots === undefined) delete process.env.AGENT_OS_ALLOWED_ROOTS;
    else process.env.AGENT_OS_ALLOWED_ROOTS = originalAllowedRoots;
  });

  it("rejects a leading-dash session handle before spawning the CLI", async () => {
    const req = new NextRequest("http://localhost/api/claude", {
      method: "POST",
      body: JSON.stringify({ prompt: "hello", sessionId: "--dangerously-skip-permissions" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: "invalid Claude session id" });
  });

  it("rejects direct bypass permission mode before spawning the CLI", async () => {
    const req = new NextRequest("http://localhost/api/claude", {
      method: "POST",
      body: JSON.stringify({ prompt: "hello", permissionMode: "bypassPermissions" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });
});
