import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { defaultAmrapTemplate, type WorkoutSession, type WorkoutStatus } from "./workout-contracts";
import { calculateWorkoutTotals, conservativeProgression, workoutXp } from "./workouts";

const DEFAULT_PATH = process.env.WORKOUT_DB_PATH || join(process.cwd(), "data", "workouts.sqlite");
type Row = Record<string, unknown>;

function parseRecord(value: unknown): Record<string, number> {
  if (typeof value !== "string") return {};
  try { return JSON.parse(value) as Record<string, number>; } catch { return {}; }
}
function parseStrings(value: unknown): Record<string, string> {
  if (typeof value !== "string") return {};
  try { return JSON.parse(value) as Record<string, string>; } catch { return {}; }
}
function secondsBetween(from: string, to: string) {
  return Math.max(0, Math.floor((new Date(to).getTime() - new Date(from).getTime()) / 1000));
}
function elapsed(row: Row, now: string) {
  const stored = Number(row.elapsed_seconds);
  return row.status === "active" && typeof row.active_since === "string" ? stored + secondsBetween(row.active_since, now) : stored;
}
function fromRow(row: Row, now = new Date().toISOString()): WorkoutSession {
  const rounds = Number(row.rounds);
  const partialReps = parseRecord(row.partial_reps_json);
  return {
    id: String(row.id), templateId: "amrap-20", status: String(row.status) as WorkoutStatus, version: Number(row.version),
    startedAt: String(row.started_at), updatedAt: String(row.updated_at),
    ...(typeof row.finished_at === "string" ? { finishedAt: row.finished_at } : {}),
    ...(row.status === "warmup" ? { warmupElapsedSeconds: secondsBetween(String(row.started_at), now) } : {}),
    elapsedSeconds: elapsed(row, now), rounds, partialReps,
    substitutions: parseStrings(row.substitutions_json),
    totalReps: calculateWorkoutTotals(defaultAmrapTemplate, rounds, partialReps).totalReps,
    ...(typeof row.difficulty === "number" ? { difficulty: row.difficulty } : {}),
    ...(typeof row.notes === "string" ? { notes: row.notes } : {}),
    ...(typeof row.pain === "number" ? { pain: row.pain === 1 } : {}),
  };
}

export function openWorkoutRepository(path = DEFAULT_PATH) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS workout_sessions (
      id TEXT PRIMARY KEY,
      template_id TEXT NOT NULL CHECK(template_id = 'amrap-20'),
      status TEXT NOT NULL CHECK(status IN ('warmup','active','paused','resting','completed','stopped')),
      started_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1 CHECK(version >= 1),
      finished_at TEXT,
      elapsed_seconds INTEGER NOT NULL DEFAULT 0 CHECK(elapsed_seconds >= 0),
      active_since TEXT,
      rounds INTEGER NOT NULL DEFAULT 0 CHECK(rounds >= 0),
      partial_reps_json TEXT NOT NULL DEFAULT '{}',
      substitutions_json TEXT NOT NULL DEFAULT '{}',
      difficulty INTEGER CHECK(difficulty BETWEEN 1 AND 10),
      notes TEXT,
      pain INTEGER CHECK(pain IS NULL OR pain IN (0,1))
    );
    CREATE INDEX IF NOT EXISTS workout_sessions_started ON workout_sessions(started_at DESC);
    CREATE TABLE IF NOT EXISTS workout_privacy (
      singleton INTEGER PRIMARY KEY CHECK(singleton = 1),
      include_in_agent_context INTEGER NOT NULL DEFAULT 0 CHECK(include_in_agent_context IN (0,1)),
      retention_days INTEGER CHECK(retention_days IS NULL OR retention_days BETWEEN 1 AND 3650),
      version INTEGER NOT NULL DEFAULT 1 CHECK(version >= 1)
    );
    INSERT OR IGNORE INTO workout_privacy(singleton, include_in_agent_context, retention_days) VALUES (1,0,NULL);
  `);
  const columns = db.prepare("PRAGMA table_info(workout_sessions)").all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === "version")) db.exec("ALTER TABLE workout_sessions ADD COLUMN version INTEGER NOT NULL DEFAULT 1");
  const privacyColumns = db.prepare("PRAGMA table_info(workout_privacy)").all() as Array<{ name: string }>;
  if (!privacyColumns.some((column) => column.name === "version")) db.exec("ALTER TABLE workout_privacy ADD COLUMN version INTEGER NOT NULL DEFAULT 1");
  const raw = (id: string) => db.prepare("SELECT * FROM workout_sessions WHERE id = ?").get(id) as Row | undefined;
  const getWorkout = (id: string, now = new Date().toISOString()) => {
    const row = raw(id); return row ? fromRow(row, now) : null;
  };
  const saveElapsed = (id: string, now: string) => {
    const row = raw(id); if (!row) return null;
    const current = elapsed(row, now);
    db.prepare("UPDATE workout_sessions SET elapsed_seconds=?, active_since=NULL, updated_at=? WHERE id=?").run(current, now, id);
    return current;
  };
  return {
    close: () => db.close(),
    createWorkout(input: { id: string; templateId: "amrap-20"; now?: string }) {
      const now = input.now ?? new Date().toISOString();
      db.exec("BEGIN IMMEDIATE");
      try {
        const active = db.prepare("SELECT id FROM workout_sessions WHERE status IN ('warmup','active','paused','resting') LIMIT 1").get();
        if (active) throw new Error("Finish or stop the active workout first.");
        db.prepare(`INSERT INTO workout_sessions(id,template_id,status,started_at,updated_at) VALUES (?,?,?,?,?)`).run(input.id, input.templateId, "warmup", now, now);
        db.exec("COMMIT");
      } catch (error) { db.exec("ROLLBACK"); throw error; }
      return getWorkout(input.id, now)!;
    },
    getWorkout,
    getActiveWorkout(now = new Date().toISOString()) {
      const row = db.prepare("SELECT * FROM workout_sessions WHERE status IN ('warmup','active','paused','resting') ORDER BY started_at DESC LIMIT 1").get() as Row | undefined;
      return row ? fromRow(row, now) : null;
    },
    setStatus(id: string, status: WorkoutStatus, now = new Date().toISOString(), expectedVersion?: number) {
      const row = raw(id); if (!row) return null;
      if (["completed", "stopped"].includes(String(row.status))) return fromRow(row, now);
      if (expectedVersion !== undefined && Number(row.version) !== expectedVersion) throw new Error("Workout changed in another request. Reload and try again.");
      if (status === "active" && !["warmup", "paused", "resting"].includes(String(row.status))) throw new Error("Workout cannot enter active state from its current state.");
      if (["paused", "resting"].includes(status) && row.status !== "active") throw new Error("Only an active workout can be paused or rested.");
      const current = elapsed(row, now);
      const activeSince = status === "active" ? now : null;
      const finishedAt = status === "stopped" ? now : null;
      const result = db.prepare("UPDATE workout_sessions SET status=?, elapsed_seconds=?, active_since=?, finished_at=COALESCE(?,finished_at), updated_at=?, version=version+1 WHERE id=? AND version=?").run(status, current, activeSince, finishedAt, now, id, Number(row.version));
      if (!result.changes) throw new Error("Workout changed in another request. Reload and try again.");
      return getWorkout(id, now);
    },
    updateProgress(id: string, patch: { rounds?: number; partialReps?: Record<string, number>; substitutions?: Record<string, string> }, now = new Date().toISOString(), expectedVersion?: number) {
      const row = raw(id); if (!row || ["completed", "stopped"].includes(String(row.status))) return row ? fromRow(row, now) : null;
      if (expectedVersion !== undefined && Number(row.version) !== expectedVersion) throw new Error("Workout changed in another request. Reload and try again.");
      const result = db.prepare("UPDATE workout_sessions SET rounds=?, partial_reps_json=?, substitutions_json=?, updated_at=?, version=version+1 WHERE id=? AND version=?").run(
        patch.rounds ?? Number(row.rounds), JSON.stringify(patch.partialReps ?? parseRecord(row.partial_reps_json)),
        JSON.stringify(patch.substitutions ?? parseStrings(row.substitutions_json)), now, id, Number(row.version),
      );
      if (!result.changes) throw new Error("Workout changed in another request. Reload and try again.");
      return getWorkout(id, now);
    },
    completeWorkout(id: string, reflection: { difficulty: number; notes: string; pain: boolean }, now = new Date().toISOString(), expectedVersion?: number) {
      const row = raw(id); if (!row) return null;
      if (["completed", "stopped"].includes(String(row.status))) return fromRow(row, now);
      if (row.status === "warmup") throw new Error("Start the workout before completing it.");
      if (expectedVersion !== undefined && Number(row.version) !== expectedVersion) throw new Error("Workout changed in another request. Reload and try again.");
      const current = elapsed(row, now);
      const result = db.prepare("UPDATE workout_sessions SET status='completed', elapsed_seconds=?, active_since=NULL, finished_at=?, difficulty=?, notes=?, pain=?, updated_at=?, version=version+1 WHERE id=? AND version=? AND status IN ('active','paused','resting')").run(current, now, reflection.difficulty, reflection.notes, reflection.pain ? 1 : 0, now, id, Number(row.version));
      if (!result.changes) throw new Error("Workout changed in another request. Reload and try again.");
      return getWorkout(id, now);
    },
    listHistory(limit = 30, now = new Date().toISOString()) {
      return (db.prepare("SELECT * FROM workout_sessions WHERE status IN ('completed','stopped') ORDER BY started_at DESC LIMIT ?").all(limit) as Row[]).map((row) => fromRow(row, now));
    },
    summary(now = new Date().toISOString()) {
      const history = (db.prepare("SELECT * FROM workout_sessions WHERE status IN ('completed','stopped') ORDER BY started_at DESC").all() as Row[]).map((row) => fromRow(row, now));
      const completed = history.filter((item) => item.status === "completed");
      const days = [...new Set(completed.map((item) => item.startedAt.slice(0, 10)))].sort().reverse();
      let currentStreak = days.length ? 1 : 0;
      for (let index = 1; index < days.length; index++) {
        if (Math.round((new Date(days[index - 1]).getTime() - new Date(days[index]).getTime()) / 86_400_000) === 1) currentStreak++;
        else break;
      }
      return {
        completedCount: completed.length,
        personalBestRounds: completed.reduce((best, item) => Math.max(best, item.rounds), 0),
        currentStreak,
        totalXp: completed.reduce((sum, item) => sum + workoutXp(item), 0),
        suggestion: conservativeProgression(completed.filter((item) => item.difficulty !== undefined).map((item) => ({ rounds: item.rounds, difficulty: item.difficulty!, pain: item.pain ?? false }))),
        history: history.slice(0, 30),
      };
    },
    getPrivacySettings() {
      const row = db.prepare("SELECT * FROM workout_privacy WHERE singleton=1").get() as Row;
      return { includeInAgentContext: Number(row.include_in_agent_context) === 1, retentionDays: row.retention_days === null ? null : Number(row.retention_days), version: Number(row.version) };
    },
    updatePrivacySettings(settings: { includeInAgentContext: boolean; retentionDays: number | null; expectedVersion: number }) {
      const result = db.prepare("UPDATE workout_privacy SET include_in_agent_context=?, retention_days=?, version=version+1 WHERE singleton=1 AND version=?").run(settings.includeInAgentContext ? 1 : 0, settings.retentionDays, settings.expectedVersion);
      if (!result.changes) throw new Error("Privacy settings changed in another request. Reload and try again.");
      return this.getPrivacySettings();
    },
    applyRetention(now = new Date().toISOString()) {
      const settings = this.getPrivacySettings();
      if (settings.retentionDays === null) return 0;
      const cutoff = new Date(new Date(now).getTime() - settings.retentionDays * 86_400_000).toISOString();
      return Number(db.prepare("DELETE FROM workout_sessions WHERE status IN ('completed','stopped') AND finished_at < ?").run(cutoff).changes);
    },
  };
}

let singleton: ReturnType<typeof openWorkoutRepository> | null = null;
export function workouts() { singleton ??= openWorkoutRepository(); return singleton; }
