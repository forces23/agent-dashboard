import { describe, expect, it } from "vitest";
import { buildExtractiveSummary, estimateTokens, planContext } from "../lib/context-planner";

const messages = Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? "assistant" as const : "user" as const, content: `message ${i} ${"x".repeat(100)}` }));

describe("context planning", () => {
  it("uses a conservative deterministic token estimate", () => {
    expect(estimateTokens("12345678")).toBe(2);
    expect(estimateTokens("")).toBe(0);
  });

  it("keeps recent turns and makes the compacted boundary visible", () => {
    const summary = buildExtractiveSummary(messages.slice(0, 8), 300);
    expect(summary).toContain("Compacted context");
    expect(summary.length).toBeLessThanOrEqual(300);
    const planned = planContext([{ role: "summary", content: summary }, ...messages.slice(8)], 500, 100);
    expect(planned.messages[0].role).toBe("system");
    expect(planned.estimatedTokens).toBeLessThanOrEqual(400);
  });

  it("never lets an imported summary exceed the available context budget", () => {
    const planned = planContext([{ role: "summary", content: "x".repeat(12_000) }, { role: "user", content: "latest" }], 1_000, 100);
    expect(planned.estimatedTokens).toBeLessThanOrEqual(900);
    expect(planned.messages[0].role).toBe("system");
    expect(planned.messages[0].content.length).toBeLessThan(12_000);
  });
});
