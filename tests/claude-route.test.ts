import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "../app/api/claude/route";

describe("Claude route argument boundary", () => {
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
