import { describe, expect, it } from "vitest";

describe("composerTrigger", () => {
  it("opens command suggestions for a slash token", async () => {
    const mod = await import("../lib/composer-suggestions").catch(() => null);
    expect(mod?.composerTrigger("/", 1)).toEqual({ type: "command", query: "" });
    expect(mod?.composerTrigger("/wea", 4)).toEqual({ type: "command", query: "wea" });
  });

  it("opens file suggestions for an at token at the cursor", async () => {
    const mod = await import("../lib/composer-suggestions").catch(() => null);
    expect(mod?.composerTrigger("review @lib/agen", 16)).toEqual({ type: "mention", query: "lib/agen" });
  });

  it("does not treat ordinary prose as a suggestion trigger", async () => {
    const mod = await import("../lib/composer-suggestions").catch(() => null);
    expect(mod?.composerTrigger("explain this", 12)).toBeNull();
  });

  it("always provides useful commands when the registry is empty", async () => {
    const mod = await import("../lib/composer-suggestions").catch(() => null);
    expect(mod?.GENERIC_COMMANDS.map((command) => command.name)).toEqual(["clear", "help", "tools"]);
  });
});
