import { mkdtempSync, mkdirSync, realpathSync, symlinkSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { allowedRoots, resolveAllowedPath, resolveContainedPath, validCapabilityName } from "../lib/filesystem-security";

describe("filesystem allowlist", () => {
  it("uses explicit production roots and only defaults to home in development", () => {
    expect(allowedRoots({ raw: "/srv/vault,/srv/code", nodeEnv: "production", home: "/home/me" })).toEqual(["/srv/vault", "/srv/code"]);
    expect(allowedRoots({ nodeEnv: "production", home: "/home/me" })).toEqual([]);
    expect(allowedRoots({ nodeEnv: "development", home: "/home/me" })).toEqual(["/home/me"]);
  });

  it("accepts descendants but rejects traversal, prefix collisions, and symlink escapes", () => {
    const base = mkdtempSync(join(tmpdir(), "agent-os-roots-"));
    const root = join(base, "allowed");
    const sibling = join(base, "allowed-evil");
    mkdirSync(root); mkdirSync(sibling);
    symlinkSync(sibling, join(root, "escape"));

    expect(resolveAllowedPath(join(root, "project"), [root])).toBe(join(realpathSync(root), "project"));
    expect(resolveAllowedPath(sibling, [root])).toBeNull();
    expect(resolveAllowedPath(join(root, "..", "allowed-evil"), [root])).toBeNull();
    expect(resolveAllowedPath(join(root, "escape"), [root])).toBeNull();
    expect(resolveContainedPath(root, "project")).toBe(join(realpathSync(root), "project"));
    expect(resolveContainedPath(root, "../allowed-evil")).toBeNull();
    expect(resolveContainedPath(root, "escape")).toBeNull();
  });

  it("rejects capability names that could become paths", () => {
    expect(validCapabilityName("review-code")).toBe(true);
    expect(validCapabilityName("team:review_code")).toBe(true);
    expect(validCapabilityName("../../secrets")).toBe(false);
    expect(validCapabilityName("folder/skill")).toBe(false);
  });
});
