import { defaultAmrapTemplate, type WorkoutSession } from "./workout-contracts";

type ProgressEvidence = { rounds: number; difficulty: number; pain: boolean };

export function calculateWorkoutTotals(
  template: typeof defaultAmrapTemplate,
  rounds: number,
  partialReps: Record<string, number>,
) {
  const byExercise = Object.fromEntries(template.exercises.map((exercise) => [
    exercise.name,
    rounds * exercise.targetReps + (partialReps[exercise.name] ?? 0),
  ]));
  return { byExercise, totalReps: Object.values(byExercise).reduce((sum, reps) => sum + reps, 0) };
}

export function conservativeProgression(history: ProgressEvidence[]): string {
  if (history.length < 3) return "Record at least three completed workouts before considering progression.";
  const recent = history.slice(0, 3);
  if (recent.some((workout) => workout.pain)) return "Pain was reported recently: do not progress. Recover, use a comfortable variation, and seek professional guidance when appropriate.";
  const averageDifficulty = recent.reduce((sum, workout) => sum + workout.difficulty, 0) / recent.length;
  if (averageDifficulty >= 8) return "Recent effort was high: keep the same targets and prioritize comfortable, controlled form.";
  return "Recent sessions were pain-free: keep the same targets for the next workout; progress only after they remain consistently comfortable.";
}

export function workoutXp(session: Pick<WorkoutSession, "status" | "rounds" | "totalReps">): number {
  return session.status === "completed" ? 50 + session.rounds * 10 + Math.min(25, Math.floor(session.totalReps / 30)) : 0;
}

export function deriveLiveTimer(input: { status: WorkoutSession["status"]; elapsedSeconds: number; syncedAtMs: number; nowMs: number }) {
  if (input.status !== "active") return input.elapsedSeconds;
  return input.elapsedSeconds + Math.max(0, Math.floor((input.nowMs - input.syncedAtMs) / 1_000));
}
