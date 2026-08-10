import { describe, expect, it } from "vitest";
import {
  SESSION_COOKIE,
  accessPolicy,
  authenticateCredentials,
  effectiveRequestOrigin,
  mutationOriginAllowed,
  safeRedirectPath,
  sessionDigest,
} from "../lib/security";

describe("access authentication", () => {
  it("accepts a matching bearer token or signed session cookie and rejects other credentials", async () => {
    const token = "correct horse battery staple";
    const session = await sessionDigest(token);

    await expect(authenticateCredentials({ authorization: `Bearer ${token}` }, token)).resolves.toBe(true);
    await expect(authenticateCredentials({ cookie: `${SESSION_COOKIE}=${session}` }, token)).resolves.toBe(true);
    await expect(authenticateCredentials({ authorization: "Bearer wrong" }, token)).resolves.toBe(false);
    await expect(authenticateCredentials({}, token)).resolves.toBe(false);
  });
});

describe("request policy", () => {
  it("fails closed without a production token but permits tokenless local development", () => {
    expect(accessPolicy("production", undefined)).toBe("misconfigured");
    expect(accessPolicy("production", "secret")).toBe("required");
    expect(accessPolicy("development", undefined)).toBe("disabled");
  });

  it("requires same-origin browser mutations while allowing safe reads and bearer clients", () => {
    const url = "https://agent.example/api/settings";
    expect(mutationOriginAllowed({ method: "GET", url })).toBe(true);
    expect(mutationOriginAllowed({ method: "POST", url, origin: "https://agent.example" })).toBe(true);
    expect(mutationOriginAllowed({ method: "POST", url, origin: "https://evil.example" })).toBe(false);
    expect(mutationOriginAllowed({ method: "POST", url, authorization: "Bearer token" })).toBe(true);
  });

  it("uses the forwarded or Host header instead of an internal server URL", () => {
    expect(effectiveRequestOrigin({ url: "http://localhost:3100/api", host: "127.0.0.1:3100" })).toBe("http://127.0.0.1:3100");
    expect(effectiveRequestOrigin({ url: "http://localhost:3100/api", forwardedHost: "agent.example", forwardedProto: "https" })).toBe("https://agent.example");
    expect(effectiveRequestOrigin({ url: "http://localhost:3100/api", host: "agent.example", forwardedHost: "stale.internal", forwardedProto: "https" })).toBe("https://agent.example");
  });

  it("only permits same-origin absolute paths after login", () => {
    expect(safeRedirectPath("/workspace?tab=1")).toBe("/workspace?tab=1");
    expect(safeRedirectPath("//evil.example")).toBe("/workspace");
    expect(safeRedirectPath("/\\evil.example")).toBe("/workspace");
    expect(safeRedirectPath("https://evil.example")).toBe("/workspace");
    expect(safeRedirectPath(null)).toBe("/workspace");
  });
});
