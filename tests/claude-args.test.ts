import { describe, expect, it } from "vitest";
import { buildClaudeArgs, validClaudeSessionId } from "../lib/claude-args";

const uuid = "123e4567-e89b-42d3-a456-426614174000";

describe("Claude CLI argv boundary", () => {
  it("accepts only UUID session handles", () => {
    expect(validClaudeSessionId(uuid)).toBe(true);
    expect(validClaudeSessionId("--dangerously-skip-permissions")).toBe(false);
    expect(validClaudeSessionId("../session")).toBe(false);
  });

  it("keeps prompt text from becoming a CLI option", () => {
    const args = buildClaudeArgs({ prompt: "--dangerously-skip-permissions", stream: false });
    expect(args.slice(-2)).toEqual(["--", "--dangerously-skip-permissions"]);
  });

  it("adds only validated resume and permission arguments", () => {
    expect(buildClaudeArgs({ prompt: "hello", stream: false, sessionId: uuid, permissionMode: "plan" }))
      .toEqual(["-p", "--output-format", "json", "--resume", uuid, "--permission-mode", "plan", "--", "hello"]);
    expect(() => buildClaudeArgs({ prompt: "hello", stream: false, sessionId: "--dangerously-skip-permissions" }))
      .toThrow("invalid Claude session id");
  });
});
