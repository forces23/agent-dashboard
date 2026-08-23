import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("workout UI contract", () => {
  it("exposes the complete workout control and accessibility surface", () => {
    const source = readFileSync(new URL("../components/WorkoutConsole.tsx", import.meta.url), "utf8");
    for (const label of ["Start warm-up", "Start workout", "Pause", "Rest", "Stop", "Complete workout", "Add round", "Workout history", "Health data privacy"]) {
      expect(source).toContain(label);
    }
    expect(source).toContain('aria-live="polite"');
    expect(source).toContain("Pain or unusual symptoms");
    expect(source).toContain("exercise.variants.map");
  });

  it("links Fitness from primary navigation", () => {
    const source = readFileSync(new URL("../components/Sidebar.tsx", import.meta.url), "utf8");
    expect(source).toContain('{ href: "/fitness", label: "Fitness"');
  });
});
