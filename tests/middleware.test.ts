import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "../middleware";
import { SESSION_COOKIE, sessionDigest } from "../lib/security";

const token = "test-access-token";

afterEach(() => vi.unstubAllEnvs());

function production(accessToken: string | undefined) {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("AGENT_OS_ACCESS_TOKEN", accessToken ?? "");
}

describe("production middleware boundary", () => {
  it("fails closed when the production token is missing", async () => {
    production(undefined);
    const res = await middleware(new NextRequest("https://agent.example/api/usage"));
    expect(res.status).toBe(503);
  });

  it("redirects unauthenticated pages to the public external origin", async () => {
    production(token);
    const req = new NextRequest("http://localhost:3100/workspace", {
      headers: { host: "agent.example", "x-forwarded-proto": "https" },
    });
    const res = await middleware(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://agent.example/login?next=%2Fworkspace");
  });

  it("accepts bearer clients and enforces origin on cookie mutations", async () => {
    production(token);
    const bearer = await middleware(new NextRequest("https://agent.example/api/usage", {
      headers: { authorization: `Bearer ${token}` },
    }));
    expect(bearer.headers.get("x-middleware-next")).toBe("1");

    const cookie = `${SESSION_COOKIE}=${await sessionDigest(token)}`;
    const rejected = await middleware(new NextRequest("https://agent.example/api/settings", {
      method: "POST",
      headers: { cookie, origin: "https://evil.example" },
    }));
    expect(rejected.status).toBe(403);

    const accepted = await middleware(new NextRequest("https://agent.example/api/settings", {
      method: "POST",
      headers: { cookie, origin: "https://agent.example" },
    }));
    expect(accepted.headers.get("x-middleware-next")).toBe("1");
  });
});
