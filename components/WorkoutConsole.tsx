"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { WorkoutSession } from "@/lib/workout-contracts";
import { deriveLiveTimer } from "@/lib/workouts";

type ExerciseName = "Crunches" | "Squats" | "Push-ups";
type ExerciseVariant = "Crunches" | "Dead bugs" | "Standing knee drives" | "Squats" | "Chair squats" | "Supported squats" | "Push-ups" | "Incline push-ups" | "Knee push-ups" | "Wall push-ups";
type Exercise = { name: ExerciseName; targetReps: number; variants: readonly ExerciseVariant[] };
type Dashboard = {
  template: { id: "amrap-20"; name: string; durationSeconds: number; warmupSeconds: number; exercises: readonly Exercise[] };
  active: WorkoutSession | null;
  summary: { completedCount: number; personalBestRounds: number; currentStreak: number; totalXp: number; suggestion: string; history: WorkoutSession[] };
  privacy: { includeInAgentContext: boolean; retentionDays: number | null; version: number };
};

const jsonHeaders = { "Content-Type": "application/json" };
const formatTime = (seconds: number) => `${Math.floor(Math.max(0, seconds) / 60).toString().padStart(2, "0")}:${Math.max(0, seconds % 60).toString().padStart(2, "0")}`;

export default function WorkoutConsole() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [workout, setWorkout] = useState<WorkoutSession | null>(null);
  const [displayElapsed, setDisplayElapsed] = useState(0);
  const [syncedAtMs, setSyncedAtMs] = useState(() => Date.now());
  const [warmupRemaining, setWarmupRemaining] = useState(180);
  const [difficulty, setDifficulty] = useState(6);
  const [notes, setNotes] = useState("");
  const [pain, setPain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/workouts", { cache: "no-store" });
    if (!response.ok) throw new Error("Workout data could not be loaded.");
    const next = await response.json() as Dashboard;
    setData(next); setWorkout(next.active); setDisplayElapsed(next.active?.elapsedSeconds ?? 0); setSyncedAtMs(Date.now());
    setWarmupRemaining(Math.max(0, next.template.warmupSeconds - (next.active?.warmupElapsedSeconds ?? 0)));
  }, []);
  useEffect(() => { load().catch((reason) => setError(String(reason))); }, [load]);
  useEffect(() => {
    if (workout?.status !== "active") return;
    const timer = window.setInterval(() => setDisplayElapsed(deriveLiveTimer({ status: workout.status, elapsedSeconds: workout.elapsedSeconds, syncedAtMs, nowMs: Date.now() })), 250);
    return () => window.clearInterval(timer);
  }, [workout, syncedAtMs]);
  useEffect(() => {
    if (workout?.status !== "warmup") return;
    const timer = window.setInterval(() => setWarmupRemaining(Math.max(0, (data?.template.warmupSeconds ?? 180) - Math.floor((Date.now() - new Date(workout.startedAt).getTime()) / 1_000))), 250);
    return () => window.clearInterval(timer);
  }, [data?.template.warmupSeconds, workout]);

  async function start() {
    setBusy(true); setError(null);
    try {
      const response = await fetch("/api/workouts", { method: "POST", headers: jsonHeaders, body: JSON.stringify({ templateId: "amrap-20" }) });
      if (!response.ok) throw new Error((await response.json()).error || "Workout could not start.");
      const result = await response.json(); setWorkout(result.workout); setDisplayElapsed(0); setSyncedAtMs(Date.now()); setWarmupRemaining(data?.template.warmupSeconds ?? 180);
    } catch (reason) { setError(String(reason)); } finally { setBusy(false); }
  }
  async function mutate(body: unknown) {
    if (!workout) return null;
    setBusy(true); setError(null);
    try {
      const response = await fetch(`/api/workouts/${workout.id}`, { method: "PATCH", headers: jsonHeaders, body: JSON.stringify({ ...(body as object), expectedVersion: workout.version }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Workout update failed.");
      setWorkout(result.workout); setDisplayElapsed(result.workout.elapsedSeconds); setSyncedAtMs(Date.now()); return result.workout as WorkoutSession;
    } catch (reason) { setError(String(reason)); return null; } finally { setBusy(false); }
  }
  async function status(next: "active" | "paused" | "resting" | "stopped") {
    if (next === "stopped" && !window.confirm("Stop this workout? Only the rounds and repetitions you recorded will be saved.")) return;
    const updated = await mutate({ action: "status", status: next });
    if (updated?.status === "stopped") await load();
  }
  async function progress(patch: Partial<Pick<WorkoutSession, "rounds" | "partialReps" | "substitutions">>) {
    await mutate({ action: "progress", rounds: patch.rounds ?? workout?.rounds, partialReps: patch.partialReps ?? workout?.partialReps, substitutions: patch.substitutions ?? workout?.substitutions });
  }
  async function complete() {
    const result = await mutate({ action: "complete", difficulty, notes, pain });
    if (result) { setNotes(""); setPain(false); await load(); }
  }
  async function updatePrivacy(includeInAgentContext: boolean, retentionDays = data?.privacy.retentionDays ?? null) {
    if (!data) return;
    const response = await fetch("/api/workouts", { method: "PATCH", headers: jsonHeaders, body: JSON.stringify({ includeInAgentContext, retentionDays, expectedVersion: data.privacy.version }) });
    if (response.ok) {
      const result = await response.json();
      setData((current) => current ? { ...current, privacy: result.privacy } : current);
    } else {
      const result = await response.json();
      setError(result.error || "Privacy settings update failed.");
      await load();
    }
  }

  const remaining = Math.max(0, (data?.template.durationSeconds ?? 1200) - displayElapsed);
  const chartMax = useMemo(() => Math.max(1, ...(data?.summary.history.map((item) => item.rounds) ?? [1])), [data]);

  if (!data) return <div className="panel workout-loading" aria-live="polite">{error ?? "Loading fitness data…"}</div>;
  return (
    <div className="workout-page">
      <header className="rf-page-header workout-header">
        <div className="rf-page-header__copy"><p className="rf-kicker">Fitness // private local record</p><h1 className="rf-page-title">Workout console</h1><p>Train consistently, record honestly, and adjust without treating modifications as failure.</p></div>
        <div className="workout-stats" aria-label="Workout totals"><span><b>{data.summary.currentStreak}</b> day streak</span><span><b>{data.summary.totalXp}</b> XP</span><span><b>{data.summary.personalBestRounds}</b> best rounds</span></div>
      </header>
      {error && <p className="workout-alert" role="alert">{error}</p>}

      <div className="workout-grid">
        <section className="panel workout-main" aria-labelledby="workout-title">
          <div className="workout-card-heading"><div><p className="rf-kicker">Current protocol</p><h2 id="workout-title">{data.template.name}</h2></div><span className={`rf-status ${workout ? "rf-status--online" : ""}`}>{workout?.status ?? "ready"}</span></div>
          {!workout ? <>
            <p className="workout-disclaimer"><strong>Move within a comfortable range.</strong> Stop if you feel pain, dizziness, chest pain, or unusual shortness of breath. This is general fitness tracking, not medical advice.</p>
            <ol className="workout-exercises">{data.template.exercises.map((exercise) => <li key={exercise.name}><b>{exercise.targetReps}</b><span>{exercise.name}</span></li>)}</ol>
            <button className="rf-button workout-primary" onClick={() => void start()} disabled={busy}>Start warm-up</button>
          </> : <>
            <div className="workout-timer" aria-live="polite"><span>{workout.status === "warmup" ? "Warm-up remaining" : "Workout remaining"}</span><strong>{formatTime(workout.status === "warmup" ? warmupRemaining : remaining)}</strong><small>{workout.status === "active" ? `${formatTime(displayElapsed)} elapsed` : workout.status}</small></div>
            <div className="workout-controls">
              {workout.status === "warmup" && <button disabled={busy} className="rf-button workout-primary" onClick={() => void status("active")}>Start workout</button>}
              {workout.status !== "active" && workout.status !== "warmup" && <button disabled={busy} className="rf-button workout-primary" onClick={() => void status("active")}>Resume</button>}
              {workout.status === "active" && <button disabled={busy} className="rf-button" onClick={() => void status("paused")}>Pause</button>}
              {workout.status === "active" && <button disabled={busy} className="rf-button" onClick={() => void status("resting")}>Rest</button>}
              <button disabled={busy} className="rf-button workout-danger" onClick={() => void status("stopped")}>Stop</button>
            </div>
            {workout.status !== "warmup" && <div className="workout-rounds"><span>Completed rounds</span><strong>{workout.rounds}</strong><button disabled={busy} className="rf-button" onClick={() => void progress({ rounds: workout.rounds + 1, partialReps: {} })}>Add round</button>{workout.rounds > 0 && <button disabled={busy} className="rf-button" aria-label="Remove one recorded round" onClick={() => void progress({ rounds: workout.rounds - 1 })}>Undo</button>}</div>}
            <div className="workout-set-list">{data.template.exercises.map((exercise) => {
              const reps = workout.partialReps[exercise.name] ?? 0;
              return <article key={exercise.name}><div><h3>{exercise.name}</h3><span>{exercise.targetReps} per round</span></div><label>Partial reps<input disabled={busy || workout.status === "warmup"} className="rf-input" type="number" min="0" max={exercise.targetReps - 1} value={reps} onChange={(event) => void progress({ partialReps: { ...workout.partialReps, [exercise.name]: Number(event.target.value) } })} /></label><label>Variation<select disabled={busy} className="rf-input" value={workout.substitutions[exercise.name] ?? exercise.name} onChange={(event) => void progress({ substitutions: { ...workout.substitutions, [exercise.name]: event.target.value as ExerciseVariant } })}><option>{exercise.name}</option>{exercise.variants.map((variant) => <option key={variant}>{variant}</option>)}</select></label></article>;
            })}</div>
            {workout.status !== "warmup" && <fieldset className="workout-reflection"><legend>Finish and reflect</legend><label>Difficulty: <b>{difficulty}/10</b><input type="range" min="1" max="10" value={difficulty} onChange={(event) => setDifficulty(Number(event.target.value))} /></label><label className="workout-check"><input type="checkbox" checked={pain} onChange={(event) => setPain(event.target.checked)} /> Pain or unusual symptoms occurred</label><label>Notes {pain && <span>(required when pain is reported)</span>}<textarea className="rf-input" value={notes} maxLength={2000} onChange={(event) => setNotes(event.target.value)} placeholder="Form, energy, substitutions, or symptoms" /></label><button className="rf-button workout-primary" disabled={busy || (pain && !notes.trim())} onClick={() => void complete()}>Complete workout</button></fieldset>}
          </>}
        </section>

        <aside className="workout-side">
          <section className="panel"><p className="rf-kicker">Progress signal</p><h2>Conservative guidance</h2><p>{data.summary.suggestion}</p><small>Based only on recorded difficulty and pain feedback. It is not medical advice.</small></section>
          <section className="panel" aria-labelledby="history-title"><p className="rf-kicker">Recorded sessions</p><h2 id="history-title">Workout history</h2>{data.summary.history.length === 0 ? <p>No completed workouts yet.</p> : <div className="workout-chart">{data.summary.history.slice(0, 10).reverse().map((item) => <div key={item.id} title={`${item.rounds} rounds, ${item.totalReps} reps`}><span style={{ height: `${Math.max(8, item.rounds / chartMax * 100)}%` }} /><small>{new Date(item.startedAt).toLocaleDateString(undefined, { month: "numeric", day: "numeric" })}</small></div>)}</div>}<ul className="workout-history-list">{data.summary.history.slice(0, 5).map((item) => <li key={item.id}><time dateTime={item.startedAt}>{new Date(item.startedAt).toLocaleDateString()}</time><span>{item.rounds} rounds · {item.totalReps} reps</span><b>{item.difficulty ? `${item.difficulty}/10` : item.status}</b></li>)}</ul></section>
          <section className="panel"><p className="rf-kicker">Consent boundary</p><h2>Health data privacy</h2><p>Workout records stay outside general agent prompts by default.</p><label className="workout-check"><input type="checkbox" checked={data.privacy.includeInAgentContext} onChange={(event) => void updatePrivacy(event.target.checked)} /> Allow workout history in directly relevant agent prompts</label><label className="workout-retention">Record retention<select className="rf-input" value={data.privacy.retentionDays ?? "forever"} onChange={(event) => void updatePrivacy(data.privacy.includeInAgentContext, event.target.value === "forever" ? null : Number(event.target.value))}><option value="forever">Keep until I change this</option><option value="30">30 days</option><option value="90">90 days</option><option value="365">1 year</option></select></label><small>No Fitbit, Garmin, Withings, or Health Connect account is connected. Those integrations remain optional and read-only.</small></section>
        </aside>
      </div>
    </div>
  );
}
