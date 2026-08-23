import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import { openWorkoutRepository } from "../lib/workout-repository";

const dirs: string[] = [];
function repository() {
  const dir = mkdtempSync(join(tmpdir(), "agent-os-workouts-"));
  dirs.push(dir);
  return { repo: openWorkoutRepository(join(dir, "workouts.sqlite")), path: join(dir, "workouts.sqlite") };
}
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

describe("workout repository", () => {
  it("persists an active workout and recovers its timer after reopening", () => {
    const { repo, path } = repository();
    const started = repo.createWorkout({ id: crypto.randomUUID(), templateId: "amrap-20", now: "2026-08-13T10:00:00.000Z" });
    repo.setStatus(started.id, "active", "2026-08-13T10:03:00.000Z");
    repo.close();

    const reopened = openWorkoutRepository(path);
    const recovered = reopened.getWorkout(started.id, "2026-08-13T10:03:42.000Z");
    expect(recovered?.status).toBe("active");
    expect(recovered?.elapsedSeconds).toBe(42);
    reopened.close();
  });

  it("recovers warm-up time after reopening without adding it to workout elapsed time", () => {
    const { repo, path } = repository();
    const started = repo.createWorkout({ id: crypto.randomUUID(), templateId: "amrap-20", now: "2026-08-13T10:00:00.000Z" });
    repo.close();
    const reopened = openWorkoutRepository(path);
    const recovered = reopened.getWorkout(started.id, "2026-08-13T10:02:00.000Z");
    expect(recovered?.warmupElapsedSeconds).toBe(120);
    expect(recovered?.elapsedSeconds).toBe(0);
    reopened.close();
  });

  it("freezes elapsed time while paused and resumes without counting the pause", () => {
    const { repo } = repository();
    const workout = repo.createWorkout({ id: crypto.randomUUID(), templateId: "amrap-20", now: "2026-08-13T10:00:00.000Z" });
    repo.setStatus(workout.id, "active", "2026-08-13T10:00:00.000Z");
    repo.setStatus(workout.id, "paused", "2026-08-13T10:01:00.000Z");
    expect(repo.getWorkout(workout.id, "2026-08-13T10:10:00.000Z")?.elapsedSeconds).toBe(60);
    repo.setStatus(workout.id, "active", "2026-08-13T10:10:00.000Z");
    expect(repo.getWorkout(workout.id, "2026-08-13T10:10:30.000Z")?.elapsedSeconds).toBe(90);
    repo.close();
  });

  it("records only explicit rounds, partial reps, and substitutions", () => {
    const { repo } = repository();
    const workout = repo.createWorkout({ id: crypto.randomUUID(), templateId: "amrap-20", now: "2026-08-13T10:00:00.000Z" });
    const updated = repo.updateProgress(workout.id, {
      rounds: 2,
      partialReps: { Crunches: 8 },
      substitutions: { "Push-ups": "Incline push-ups" },
    }, "2026-08-13T10:05:00.000Z");
    expect(updated?.totalReps).toBe(98);
    expect(updated?.substitutions).toEqual({ "Push-ups": "Incline push-ups" });
    repo.close();
  });

  it("completes with reflection, history, XP, personal best, and streak", () => {
    const { repo } = repository();
    for (const [day, rounds] of [["10", 3], ["11", 4], ["12", 5]] as const) {
      const session = repo.createWorkout({ id: crypto.randomUUID(), templateId: "amrap-20", now: `2026-08-${day}T10:00:00.000Z` });
      repo.setStatus(session.id, "active", `2026-08-${day}T10:01:00.000Z`);
      repo.updateProgress(session.id, { rounds, partialReps: {} }, `2026-08-${day}T10:19:00.000Z`);
      repo.completeWorkout(session.id, { difficulty: 6, notes: "Controlled", pain: false }, `2026-08-${day}T10:20:00.000Z`);
    }
    const summary = repo.summary("2026-08-13T10:00:00.000Z");
    expect(summary.completedCount).toBe(3);
    expect(summary.personalBestRounds).toBe(5);
    expect(summary.currentStreak).toBe(3);
    expect(summary.totalXp).toBeGreaterThan(0);
    expect(summary.history).toHaveLength(3);
    repo.close();
  });

  it("stores consent separately and defaults health prompt sharing to off", () => {
    const { repo } = repository();
    expect(repo.getPrivacySettings()).toEqual({ includeInAgentContext: false, retentionDays: null, version: 1 });
    expect(repo.updatePrivacySettings({ includeInAgentContext: true, retentionDays: 90, expectedVersion: 1 })).toEqual({ includeInAgentContext: true, retentionDays: 90, version: 2 });
    repo.close();
  });

  it("rejects stale privacy writes from another tab or process", () => {
    const { repo, path } = repository();
    const other = openWorkoutRepository(path);
    const initial = repo.getPrivacySettings();
    expect(repo.updatePrivacySettings({ includeInAgentContext: true, retentionDays: null, expectedVersion: initial.version }).version).toBe(2);
    expect(() => other.updatePrivacySettings({ includeInAgentContext: false, retentionDays: 30, expectedVersion: initial.version })).toThrow(/changed/i);
    expect(repo.getPrivacySettings()).toEqual({ includeInAgentContext: true, retentionDays: null, version: 2 });
    other.close(); repo.close();
  });

  it("enforces one active workout and makes terminal completion immutable", () => {
    const { repo } = repository();
    const first = repo.createWorkout({ id: crypto.randomUUID(), templateId: "amrap-20", now: "2026-08-13T10:00:00.000Z" });
    expect(() => repo.createWorkout({ id: crypto.randomUUID(), templateId: "amrap-20", now: "2026-08-13T10:01:00.000Z" })).toThrow();
    repo.setStatus(first.id, "active", "2026-08-13T10:02:00.000Z");
    repo.completeWorkout(first.id, { difficulty: 6, notes: "Original", pain: false }, "2026-08-13T10:20:00.000Z");
    const repeated = repo.completeWorkout(first.id, { difficulty: 10, notes: "Overwrite", pain: true }, "2026-08-13T10:30:00.000Z");
    expect(repeated?.difficulty).toBe(6);
    expect(repeated?.notes).toBe("Original");
    expect(repeated?.pain).toBe(false);
    repo.close();
  });

  it("applies configured retention without deleting an active workout", () => {
    const { repo } = repository();
    const old = repo.createWorkout({ id: crypto.randomUUID(), templateId: "amrap-20", now: "2026-01-01T10:00:00.000Z" });
    repo.setStatus(old.id, "active", "2026-01-01T10:01:00.000Z");
    repo.completeWorkout(old.id, { difficulty: 5, notes: "Old", pain: false }, "2026-01-01T10:20:00.000Z");
    repo.updatePrivacySettings({ includeInAgentContext: false, retentionDays: 30, expectedVersion: 1 });
    const active = repo.createWorkout({ id: crypto.randomUUID(), templateId: "amrap-20", now: "2026-08-13T10:00:00.000Z" });
    expect(repo.applyRetention("2026-08-13T10:00:00.000Z")).toBe(1);
    expect(repo.getWorkout(old.id)).toBeNull();
    expect(repo.getWorkout(active.id)).not.toBeNull();
    repo.close();
  });

  it("keeps explicitly stopped sessions visible without awarding completion XP", () => {
    const { repo } = repository();
    const session = repo.createWorkout({ id: crypto.randomUUID(), templateId: "amrap-20", now: "2026-08-13T10:00:00.000Z" });
    repo.updateProgress(session.id, { rounds: 1, partialReps: { Crunches: 3 } });
    repo.setStatus(session.id, "stopped", "2026-08-13T10:05:00.000Z");
    const summary = repo.summary("2026-08-13T10:06:00.000Z");
    expect(summary.completedCount).toBe(0);
    expect(summary.totalXp).toBe(0);
    expect(summary.history).toEqual([expect.objectContaining({ id: session.id, status: "stopped", rounds: 1, totalReps: 48 })]);
    repo.close();
  });

  it("rejects completion during warm-up", () => {
    const { repo } = repository();
    const session = repo.createWorkout({ id: crypto.randomUUID(), templateId: "amrap-20", now: "2026-08-13T10:00:00.000Z" });
    expect(() => repo.completeWorkout(session.id, { difficulty: 6, notes: "", pain: false }, "2026-08-13T10:01:00.000Z", session.version)).toThrow(/start/i);
    expect(repo.summary().completedCount).toBe(0);
    repo.close();
  });

  it("rejects stale mutations instead of overwriting newer progress", () => {
    const { repo } = repository();
    const session = repo.createWorkout({ id: crypto.randomUUID(), templateId: "amrap-20", now: "2026-08-13T10:00:00.000Z" });
    const active = repo.setStatus(session.id, "active", "2026-08-13T10:01:00.000Z", session.version)!;
    const updated = repo.updateProgress(session.id, { rounds: 1 }, "2026-08-13T10:02:00.000Z", active.version)!;
    expect(updated.rounds).toBe(1);
    expect(() => repo.updateProgress(session.id, { rounds: 2 }, "2026-08-13T10:03:00.000Z", active.version)).toThrow(/changed/i);
    expect(repo.getWorkout(session.id)?.rounds).toBe(1);
    repo.close();
  });
});
