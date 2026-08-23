import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import { openWorkoutRepository } from "../lib/workout-repository";
import { workoutAgentContext } from "../lib/workout-context";

const dirs: string[] = [];
function makeRepo() {
  const dir = mkdtempSync(join(tmpdir(), "agent-os-workout-context-")); dirs.push(dir);
  return openWorkoutRepository(join(dir, "workouts.sqlite"));
}
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

describe("workout prompt privacy", () => {
  it("excludes health data without explicit consent", () => {
    const repo = makeRepo();
    expect(workoutAgentContext(repo, "How should I improve my workout?")).toBe("");
    repo.close();
  });

  it("excludes health data from unrelated prompts even with consent", () => {
    const repo = makeRepo();
    repo.updatePrivacySettings({ includeInAgentContext: true, retentionDays: null, expectedVersion: 1 });
    expect(workoutAgentContext(repo, "Write a TypeScript function")).toBe("");
    repo.close();
  });

  it("provides a bounded summary only for directly relevant prompts with consent", () => {
    const repo = makeRepo();
    repo.updatePrivacySettings({ includeInAgentContext: true, retentionDays: null, expectedVersion: 1 });
    const session = repo.createWorkout({ id: crypto.randomUUID(), templateId: "amrap-20", now: "2026-08-12T10:00:00.000Z" });
    repo.setStatus(session.id, "active", "2026-08-12T10:01:00.000Z");
    repo.updateProgress(session.id, { rounds: 4, partialReps: {} });
    repo.completeWorkout(session.id, { difficulty: 6, notes: "private symptom detail", pain: false });
    const context = workoutAgentContext(repo, "How is my fitness workout progress?");
    expect(context).toContain("4 rounds");
    expect(context).not.toContain("private symptom detail");
    repo.close();
  });
});
