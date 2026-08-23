import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { POST as agent } from "../app/api/agent/route";
import { POST as claude } from "../app/api/claude/route";
import { POST as image } from "../app/api/jobs/image/route";
import { POST as route } from "../app/api/route/route";

function request(path: string, body: string) {
  return new NextRequest(`http://localhost${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

describe("public mutation route validation", () => {
  it.each([
    ["agent", agent, "/api/agent"],
    ["claude", claude, "/api/claude"],
    ["image", image, "/api/jobs/image"],
    ["route", route, "/api/route"],
  ] as const)("rejects malformed JSON on %s before doing work", async (_name, handler, path) => {
    const response = await handler(request(path, "{"));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "Invalid JSON request body." });
  });

  it("rejects unknown Claude fields before spawning a subprocess", async () => {
    const response = await claude(request("/api/claude", JSON.stringify({ prompt: "hello", executable: "/tmp/evil" })));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain("Unrecognized key");
  });
});
