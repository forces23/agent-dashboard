import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("composer overlay styling", () => {
  it("does not clip suggestion menus positioned above the composer", () => {
    const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");
    const composerRule = css.match(/\.rf-composer\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(composerRule).not.toContain("clip-path");
  });
});
