# V3 Phase 3 — Fitness and Wellbeing Loop

Status: implemented locally. V3 Phase 0 production deployment remains deferred.

## User-visible result

Agent OS now has a Fitness destination at `/fitness` with a durable 20-minute AMRAP workflow:

- Three-minute warm-up and 20-minute workout timers.
- Start, pause, rest, resume, stop, and complete controls.
- Explicit completed rounds and partial repetitions.
- Crunch, squat, and push-up substitutions, including incline, knee, and wall push-ups.
- Difficulty, notes, and pain/symptom reflection.
- Workout history, repetition totals, streak, XP, personal-best rounds, and a trend chart.
- Conservative progression guidance based only on recorded pain-free sessions.
- A separate health-data consent boundary.

## Durability

Workout records use a private SQLite database at `data/workouts.sqlite` by default. Override it with `WORKOUT_DB_PATH`.

Active elapsed time is derived from persisted timestamps. Warm-up and active workout timers therefore recover after browser refresh and server restart. Paused and resting time is not counted as workout time.

Live timers are calculated from wall-clock timestamps rather than interval callback counts, so background-tab throttling does not silently slow the displayed timer. Workout and privacy mutations carry an expected record version and fail with a conflict instead of overwriting newer progress, consent, or retention settings from another tab or process.

Only explicitly recorded rounds and partial repetitions are counted. Stopping does not infer progress from elapsed time.

## API

Authenticated routes:

- `GET /api/workouts` — template, active session, history summary, and privacy setting.
- `POST /api/workouts` — start a workout.
- `PATCH /api/workouts` — update health-context consent and retention preference.
- `GET /api/workouts/:id` — read one workout.
- `PATCH /api/workouts/:id` — status, progress, substitution, and completion mutations.

Responses use `Cache-Control: private, no-store`. Mutation payloads are strict and bounded. Exercise names and substitutions are allowlisted.

## Health privacy

Workout data is excluded from general model prompts by default. If the user explicitly enables the Fitness consent toggle, Agent OS includes only a bounded summary for directly relevant workout or fitness prompts. Free-form workout notes are never injected. The context includes no diagnostic claim and conservative guidance only.

Fitbit, Garmin, Withings, and Health Connect are not connected. The UI identifies these as future optional read-only integrations rather than pretending they are available.

## Safety limits

This feature is a general fitness tracker, not medical care. It tells the user to stop for pain, dizziness, chest pain, or unusual shortness of breath. Pain requires a note before completion, prevents progression recommendations, and is surfaced only as a boolean in an explicitly authorized relevant prompt summary.

## Verification

The implementation has targeted coverage for:

- Strict contracts and allowlists.
- Explicit repetition calculations.
- Active and warm-up timer recovery.
- Pause and resume timing.
- SQLite history, XP, personal bests, and streaks.
- API validation and private cache headers.
- Health-context consent and relevance filtering.
- Required UI controls and navigation.

Full project verification commands:

```bash
npm run test
npx tsc --noEmit
npm run build
npm audit --omit=dev --audit-level=moderate
git diff --check
```

## Deliberately deferred

- Scheduled workout reminders need V3 Phase 4’s durable scheduler and notification foundation.
- Device data from Fitbit, Garmin, Withings, or Health Connect remains optional future work.
- Production hosting, backup, and unattended operation remain V3 Phase 0 and were not implemented.
