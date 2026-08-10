import { describe, expect, it } from "vitest";
import { parseServerConfig, publicServer, validServerName } from "../lib/mcp";

describe("MCP registry boundary", () => {
  it("never exposes configured environment values in the public server view", () => {
    const view = publicServer("github", {
      type: "stdio",
      command: "npx",
      args: ["-y", "server"],
      env: { GITHUB_TOKEN: "top-secret" },
    });
    expect(view).toEqual({ name: "github", target: "npx", status: "configured", connected: true, source: "registry", disabled: false });
    expect(JSON.stringify(view)).not.toContain("top-secret");

    const remote = publicServer("remote", { type: "http", url: "https://user:password@mcp.example/api?token=secret" });
    expect(remote.target).toBe("https://mcp.example");
    expect(JSON.stringify(remote)).not.toContain("secret");
  });

  it("accepts only safe names and supported, well-shaped transports", () => {
    expect(validServerName("github-tools_2")).toBe(true);
    expect(validServerName("../escape")).toBe(false);
    expect(parseServerConfig({ type: "http", url: "https://mcp.example/api" })).toEqual({ type: "http", url: "https://mcp.example/api" });
    expect(parseServerConfig({ type: "stdio", command: "npx", args: ["-y", "server"], env: { TOKEN: "x" } })).toEqual({ type: "stdio", command: "npx", args: ["-y", "server"], env: { TOKEN: "x" } });
    expect(() => parseServerConfig({ type: "http", url: "file:///etc/passwd" })).toThrow();
    expect(() => parseServerConfig({ type: "stdio", command: "" })).toThrow();
    expect(() => parseServerConfig({ type: "stdio", command: "npx", args: [1] })).toThrow();
  });
});
