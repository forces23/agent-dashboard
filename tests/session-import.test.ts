import { describe, expect, it } from "vitest";
import { legacySessionsToBundle } from "../lib/session-import";

const legacy = [{ id: "11111111-1111-4111-8111-111111111111", title: "Old", target: { kind: "auto" as const }, messages: [{ role: "user" as const, content: "hello" }, { role: "assistant" as const, content: "hi" }] }];

describe("legacy localStorage migration", () => {
  it("produces stable message IDs and preserves content without mutating input", () => {
    const a = legacySessionsToBundle(legacy, "2026-01-01T00:00:00.000Z");
    const b = legacySessionsToBundle(legacy, "2026-02-01T00:00:00.000Z");
    expect(a.messages.map((m) => m.id)).toEqual(b.messages.map((m) => m.id));
    expect(a.messages.map((m) => [m.ordinal, m.role, m.content])).toEqual([[0, "user", "hello"], [1, "assistant", "hi"]]);
    expect(legacy[0].messages[0]).toEqual({ role: "user", content: "hello" });
  });
});
