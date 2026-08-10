import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as login } from "../app/api/auth/login/route";

const url = "https://agent.example/api/auth/login";

afterEach(() => vi.unstubAllEnvs());

describe("login route", () => {
  it("rejects an invalid token without setting a cookie", async () => {
    vi.stubEnv("AGENT_OS_ACCESS_TOKEN", "expected-token");
    const res = await login(new NextRequest(url, { method: "POST", body: JSON.stringify({ token: "wrong" }) }));
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("exchanges a valid token for a hardened production cookie", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AGENT_OS_ACCESS_TOKEN", "expected-token");
    const res = await login(new NextRequest(url, { method: "POST", body: JSON.stringify({ token: "expected-token" }) }));
    const cookie = res.headers.get("set-cookie")?.toLowerCase() ?? "";
    expect(res.status).toBe(200);
    expect(cookie).toContain("agentos_session=");
    expect(cookie).toContain("httponly");
    expect(cookie).toContain("samesite=strict");
    expect(cookie).toContain("secure");
  });
});
