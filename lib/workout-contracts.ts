import { z } from "zod";

const isoTimestamp = z.string().datetime({ offset: true });
const exerciseNames = ["Crunches", "Squats", "Push-ups"] as const;
const variants = ["Crunches", "Dead bugs", "Standing knee drives", "Squats", "Chair squats", "Supported squats", "Push-ups", "Incline push-ups", "Knee push-ups", "Wall push-ups"] as const;
const partialRepsSchema = z.partialRecord(z.enum(exerciseNames), z.number().int().min(0).max(14));
const substitutionsSchema = z.partialRecord(z.enum(exerciseNames), z.enum(variants));

export const defaultAmrapTemplate = {
  id: "amrap-20",
  name: "20-minute AMRAP",
  durationSeconds: 20 * 60,
  warmupSeconds: 180,
  exercises: [
    { name: "Crunches", targetReps: 15, variants: ["Dead bugs", "Standing knee drives"] },
    { name: "Squats", targetReps: 15, variants: ["Chair squats", "Supported squats"] },
    { name: "Push-ups", targetReps: 15, variants: ["Incline push-ups", "Knee push-ups", "Wall push-ups"] },
  ],
} as const;

export const workoutStatusSchema = z.enum(["warmup", "active", "paused", "resting", "completed", "stopped"]);
export type WorkoutStatus = z.infer<typeof workoutStatusSchema>;

export const createWorkoutSchema = z.object({ templateId: z.literal("amrap-20") }).strict();
export const startWorkoutSchema = createWorkoutSchema.extend({ id: z.string().uuid().optional() }).strict();

export const privacySettingsSchema = z.object({
  includeInAgentContext: z.boolean(),
  retentionDays: z.number().int().min(1).max(3650).nullable(),
  expectedVersion: z.number().int().min(1),
}).strict();

export const workoutMutationSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status"), status: z.enum(["active", "paused", "resting", "stopped"]), expectedVersion: z.number().int().min(1) }).strict(),
  z.object({
    action: z.literal("progress"),
    expectedVersion: z.number().int().min(1),
    rounds: z.number().int().min(0).max(10_000).optional(),
    partialReps: partialRepsSchema.optional(),
    substitutions: substitutionsSchema.optional(),
  }).strict(),
  z.object({
    action: z.literal("complete"),
    expectedVersion: z.number().int().min(1),
    difficulty: z.number().int().min(1).max(10),
    notes: z.string().trim().max(2_000),
    pain: z.boolean(),
  }).strict().refine((value) => !value.pain || value.notes.length > 0, { message: "Add a note when pain is reported", path: ["notes"] }),
]);

export const updateWorkoutSchema = z.object({
  status: workoutStatusSchema.optional(),
  elapsedSeconds: z.number().int().min(0).max(24 * 60 * 60).optional(),
  rounds: z.number().int().min(0).max(10_000).optional(),
  partialReps: partialRepsSchema.optional(),
  substitutions: substitutionsSchema.optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "At least one progress field is required");

export const completeWorkoutSchema = z.object({
  elapsedSeconds: z.number().int().min(0).max(24 * 60 * 60),
  rounds: z.number().int().min(0).max(10_000),
  partialReps: partialRepsSchema,
  substitutions: substitutionsSchema.optional(),
  difficulty: z.number().int().min(1).max(10),
  notes: z.string().trim().max(2_000).default(""),
  pain: z.boolean(),
}).strict().refine((value) => !value.pain || value.notes.length > 0, { message: "Add a note when pain is reported", path: ["notes"] });

export const workoutSessionSchema = z.object({
  id: z.string().uuid(),
  templateId: z.literal("amrap-20"),
  status: workoutStatusSchema,
  startedAt: isoTimestamp,
  version: z.number().int().min(1),
  updatedAt: isoTimestamp.optional(),
  finishedAt: isoTimestamp.optional(),
  warmupElapsedSeconds: z.number().int().min(0).max(24 * 60 * 60).optional(),
  elapsedSeconds: z.number().int().min(0).max(24 * 60 * 60),
  rounds: z.number().int().min(0).max(10_000),
  partialReps: partialRepsSchema,
  substitutions: substitutionsSchema,
  totalReps: z.number().int().min(0).max(1_000_000),
  difficulty: z.number().int().min(1).max(10).optional(),
  notes: z.string().max(2_000).optional(),
  pain: z.boolean().optional(),
}).strict();

export type WorkoutSession = z.infer<typeof workoutSessionSchema>;
export type CreateWorkout = z.infer<typeof createWorkoutSchema>;
export type UpdateWorkout = z.infer<typeof updateWorkoutSchema>;
export type CompleteWorkout = z.infer<typeof completeWorkoutSchema>;
