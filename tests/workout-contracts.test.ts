import { describe, expect, it } from "vitest";
import {
  completeWorkoutSchema,
  createWorkoutSchema,
  defaultAmrapTemplate,
  updateWorkoutSchema,
  workoutSessionSchema,
} from "../lib/workout-contracts";
import { calculateWorkoutTotals, conservativeProgression, deriveLiveTimer } from "../lib/workouts";

describe("workout contracts and domain", () => {
  it("defines the safe 20-minute AMRAP template", () => {
    expect(defaultAmrapTemplate.durationSeconds).toBe(20 * 60);
    expect(defaultAmrapTemplate.exercises.map((exercise) => [exercise.name, exercise.targetReps])).toEqual([
      ["Crunches", 15], ["Squats", 15], ["Push-ups", 15],
    ]);
    expect(defaultAmrapTemplate.exercises.find((exercise) => exercise.name === "Push-ups")?.variants).toEqual(expect.arrayContaining(["Incline push-ups", "Knee push-ups"]));
  });

  it("strictly validates start, progress, and completion payloads", () => {
    expect(createWorkoutSchema.safeParse({ templateId: "amrap-20" }).success).toBe(true);
    expect(createWorkoutSchema.safeParse({ templateId: "amrap-20", admin: true }).success).toBe(false);
    expect(updateWorkoutSchema.safeParse({ status: "paused", elapsedSeconds: 45, rounds: 1, partialReps: { Crunches: 4 } }).success).toBe(true);
    expect(updateWorkoutSchema.safeParse({ rounds: -1 }).success).toBe(false);
    expect(updateWorkoutSchema.safeParse({ partialReps: { Crunches: 15 } }).success).toBe(false);
    expect(updateWorkoutSchema.safeParse({ partialReps: { Burpees: 4 } }).success).toBe(false);
    expect(updateWorkoutSchema.safeParse({ substitutions: { "Push-ups": "One-arm push-ups" } }).success).toBe(false);
    expect(completeWorkoutSchema.safeParse({ elapsedSeconds: 1200, rounds: 5, partialReps: {}, difficulty: 7, notes: "Strong form", pain: false }).success).toBe(true);
    expect(completeWorkoutSchema.safeParse({ elapsedSeconds: 1200, rounds: 5, partialReps: {}, difficulty: 7, pain: true, notes: "" }).success).toBe(false);
  });

  it("never fabricates completed repetitions from elapsed time", () => {
    const totals = calculateWorkoutTotals(defaultAmrapTemplate, 3, { Crunches: 10, Squats: 5 });
    expect(totals.totalReps).toBe(150);
    expect(totals.byExercise).toEqual({ Crunches: 55, Squats: 50, "Push-ups": 45 });
  });

  it("requires explicit progress for a stopped workout", () => {
    const result = workoutSessionSchema.safeParse({
      id: crypto.randomUUID(), templateId: "amrap-20", status: "stopped", startedAt: new Date().toISOString(),
      version: 1, elapsedSeconds: 100, rounds: 0, partialReps: {}, substitutions: {}, totalReps: 0,
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.rounds).toBe(0);
  });

  it("makes conservative suggestions only from sufficient pain-free evidence", () => {
    expect(conservativeProgression([])).toContain("Record at least three");
    expect(conservativeProgression([
      { rounds: 3, difficulty: 7, pain: false },
      { rounds: 4, difficulty: 6, pain: false },
      { rounds: 4, difficulty: 6, pain: false },
    ])).toContain("keep the same targets");
    expect(conservativeProgression([
      { rounds: 3, difficulty: 7, pain: false },
      { rounds: 4, difficulty: 8, pain: true },
      { rounds: 4, difficulty: 6, pain: false },
    ])).toContain("do not progress");
  });

  it("derives live timers from wall-clock time rather than callback counts", () => {
    expect(deriveLiveTimer({ status: "active", elapsedSeconds: 10, syncedAtMs: 1_000, nowMs: 6_500 })).toBe(15);
    expect(deriveLiveTimer({ status: "paused", elapsedSeconds: 10, syncedAtMs: 1_000, nowMs: 60_000 })).toBe(10);
  });
});
