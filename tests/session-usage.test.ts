import { describe, expect, it } from "vitest";
import { aggregateSessionUsage } from "../lib/costlog";

describe("session usage", () => {
  it("separates measured tokens from estimated cost attribution", () => {
    const result = aggregateSessionUsage([
      { ts: "2026-01-01T00:00:00Z", model: "m", category: "agent", promptTokens: 10, completionTokens: 5, costUsd: 0, sessionId: "s" },
      { ts: "2026-01-01T00:00:01Z", model: "m", category: "agent", promptTokens: 2, completionTokens: 3, costUsd: 0, sessionId: "other" },
    ], "s");
    expect(result).toMatchObject({ calls: 1, promptTokens: 10, completionTokens: 5 });
    expect(result.costKind).toBe("unavailable");
  });
});
