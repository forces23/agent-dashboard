import { describe, expect, it } from "vitest";
import { nextAgentAttempt } from "../lib/agent-retry";

describe("canonical agent escalation policy", () => {
  it("escalates an auto-routed retryable failure before meaningful output", () => {
    const next = nextAgentAttempt({ category: "quick", manualModel: false, meaningfulOutput: false, attemptedModels: [] });
    expect(next?.category).toBe("code");
    expect(next?.model).toBeTruthy();
  });

  it("never retries a manual model or a run that may have produced effects", () => {
    expect(nextAgentAttempt({ category: "quick", manualModel: true, meaningfulOutput: false, attemptedModels: [] })).toBeNull();
    expect(nextAgentAttempt({ category: "quick", manualModel: false, meaningfulOutput: true, attemptedModels: [] })).toBeNull();
  });

  it("does not loop back to an already-attempted model", () => {
    const first = nextAgentAttempt({ category: "quick", manualModel: false, meaningfulOutput: false, attemptedModels: [] });
    expect(first).not.toBeNull();
    expect(nextAgentAttempt({ category: "quick", manualModel: false, meaningfulOutput: false, attemptedModels: [first!.model] })).toBeNull();
  });
});
