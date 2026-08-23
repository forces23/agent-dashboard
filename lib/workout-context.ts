import type { openWorkoutRepository } from "./workout-repository";

type WorkoutRepository = ReturnType<typeof openWorkoutRepository>;
const RELEVANT = /\b(workout|fitness|exercise|training|reps?|rounds?|amrap|push[- ]?ups?|squats?|crunches|wellbeing)\b/i;

export function workoutAgentContext(repo: WorkoutRepository, prompt: string): string {
  if (!repo.getPrivacySettings().includeInAgentContext || !RELEVANT.test(prompt)) return "";
  const summary = repo.summary();
  const recent = summary.history.slice(0, 3).map((workout) =>
    `${workout.startedAt.slice(0, 10)}: ${workout.rounds} rounds, ${workout.totalReps} reps${workout.difficulty ? `, difficulty ${workout.difficulty}/10` : ""}${workout.pain ? ", pain reported" : ""}`,
  );
  return [
    "User-authorized workout summary (use only for this directly relevant request; do not diagnose):",
    `Completed workouts: ${summary.completedCount}; current streak: ${summary.currentStreak}; personal best: ${summary.personalBestRounds} rounds.`,
    ...recent,
    `Conservative local guidance: ${summary.suggestion}`,
  ].join("\n");
}
