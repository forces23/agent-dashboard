import { describe, expect, it } from "vitest";

describe("Agent OS system map", () => {
  it("models the current runtime architecture without retired placeholder systems", async () => {
    const mod = await import("../lib/system-map").catch(() => null);
    const ids = mod?.SYSTEM_NODES.map((node) => node.id) ?? [];

    expect(ids).toEqual(expect.arrayContaining([
      "workspace", "agent-runtime", "claude-runtime", "router",
      "openrouter", "anthropic-direct", "ollama", "memory-vault",
      "profile-context", "tool-registry", "mcp", "skills", "subagents",
      "grounding", "media", "usage", "sessions", "golden-bench",
    ]));
    expect(ids).not.toEqual(expect.arrayContaining(["discord", "n8n", "hermes"]));
  });

  it("contains only links whose endpoints exist", async () => {
    const mod = await import("../lib/system-map").catch(() => null);
    const ids = new Set(mod?.SYSTEM_NODES.map((node) => node.id) ?? []);
    const invalid = (mod?.SYSTEM_LINKS ?? []).filter((link) => !ids.has(link.from) || !ids.has(link.to));
    expect(invalid).toEqual([]);
  });

  it("shows the primary and secondary chat runtimes as distinct paths", async () => {
    const mod = await import("../lib/system-map").catch(() => null);
    const links = mod?.SYSTEM_LINKS ?? [];
    expect(links).toContainEqual(expect.objectContaining({ from: "workspace", to: "agent-runtime" }));
    expect(links).toContainEqual(expect.objectContaining({ from: "workspace", to: "claude-runtime" }));
    expect(links).toContainEqual(expect.objectContaining({ from: "agent-runtime", to: "router" }));
    expect(links).not.toContainEqual(expect.objectContaining({ from: "claude-runtime", to: "router" }));
  });
});
