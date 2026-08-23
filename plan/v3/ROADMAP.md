# Agent OS v3 roadmap — private J.A.R.V.I.S.-style life operating system

## Product vision

Agent OS v3 evolves the existing personal AI control plane into a private, proactive, platform-neutral life operating system inspired by J.A.R.V.I.S.

The inspiration is not unrestricted autonomy or cinematic surveillance. It is the useful part of the idea:

- one assistant with a continuing relationship and durable memory;
- a command center that understands the day, goals, commitments, and environment;
- timely briefings and suggestions instead of waiting for every prompt;
- natural text and voice interaction from any device;
- tools that can research, plan, communicate, and perform approved chores;
- visible reasoning, provenance, permissions, cost, and action history;
- strong privacy boundaries around identity, location, health, communications, and home data.

The daily product loop is:

```text
OBSERVE → PRIORITIZE → PROPOSE → APPROVE → ACT → TRACK → REVIEW → LEARN
```

Agent OS should help the user make progress without becoming manipulative, noisy, unsafe, or falsely confident.

## Platform strategy

V3 is Apple-independent and designed to run continuously on a persistent Linux server or cloud container.

Recommended deployment shape:

```text
Phone / tablet / browser / future Android app
                     │
                     ▼
            Agent OS web/PWA shell
                     │
                     ▼
        Persistent application and agent runtime
                     │
          ┌──────────┼───────────┐
          ▼          ▼           ▼
     PostgreSQL   Scheduler    Worker/queue
     or SQLite    + run log    + approvals
          │
          ├── Internal tasks, goals, workouts, XP
          ├── Durable conversations and memory
          ├── Google Workspace and Google Maps
          ├── Weather, local events, movies, games, astronomy
          ├── Spotify and Home Assistant
          ├── Notion/Todoist optional synchronization
          └── Push notifications; optional SMS/email actions
```

Deployment priorities:

1. A private persistent Linux server behind Tailscale is the simplest initial production target.
2. AWS should use a persistent container or VM for the main runtime, not Lambda alone.
3. Vercel may host a frontend, but it is not the sole backend for long-running MCP connections, scheduled work, SQLite, or persistent agent processes.
4. PostgreSQL becomes the preferred database when running multiple processes or replicas; SQLite remains supported for a single persistent host with reliable backups.
5. Every external integration is optional and capability-detected. The product must degrade honestly when a provider is unavailable.

## Product principles

### One assistant, not a collection of disconnected apps

Chat, briefings, tasks, goals, workouts, email triage, weather, navigation, and automation share one identity, permission system, memory model, and audit trail.

### Proactive but not presumptuous

The assistant may surface information and propose actions. It must not send, spend, publish, delete, unlock, sign, apply, or make irreversible changes without the required approval.

### Internal life model, optional external synchronization

Agent OS owns the canonical model for:

- tasks and categories;
- goals and milestones;
- workouts and progress;
- XP, streaks, and rewards;
- saved-place labels;
- briefings and review history;
- action proposals and approval records.

Todoist, Notion, Google Tasks, and similar services are optional synchronization targets, not mandatory foundations.

### Privacy is architectural

- Encrypt traffic in transit and sensitive storage at rest.
- Keep credentials in a dedicated secret store, never in browser state, prompts, logs, exports, or MCP status responses.
- Minimize what each integration can access.
- Keep health, precise location, contacts, voiceprints, and communications in separately controlled data classes.
- Record what information was sent to which provider and why.
- Make export, retention, revocation, and deletion understandable.
- Treat remote content, email, webpages, documents, MCP results, images, and voice transcripts as untrusted data.
- Do not claim that leakage is impossible; design to minimize, detect, contain, and audit exposure.

### Explain and verify

Recommendations show their inputs and uncertainty. Current facts carry sources and retrieval times. Astronomy is distinguished from astrology; horoscope content is clearly entertainment. Health features do not diagnose or override professional advice.

## Trust and action model

Every tool operation receives one action class:

| Class | Examples | Default policy |
|---|---|---|
| Read | weather, calendar lookup, task lookup | Allow within granted scope |
| Suggest | draft email, propose schedule, recommend event | Allow and display |
| Write | create task, edit note, add event | Confirm initially; scoped rules later |
| Communicate | send email/SMS/message, post publicly | Explicit approval with final preview |
| Spend | checkout, purchase, paid booking, refund | Strong confirmation every time |
| Execute | browser automation, scripts, device commands | Scoped approval and timeout |
| Destructive | delete data, cancel booking, revoke access | Strong confirmation and rollback guidance |
| Physical/security | locks, garages, alarms, ovens | Deny by default; separate high-assurance policy |

Approval records must include actor, action, target, redacted parameters, risk class, time, result, and available rollback instructions. Retry must never duplicate consequential effects.

## V2 foundation carried forward

V3 builds on, rather than replaces, the completed V2 foundation:

- production authentication and same-origin mutation protection;
- filesystem and subprocess confinement;
- canonical provider-neutral agent runtime;
- typed streaming events, cancellation, deadlines, and safe retry;
- durable SQLite conversations, migration, search, export/import, and reversible compaction;
- memory vault, grounding, MCP registry, skills, subagents, routing, and usage accounting.

Before V3 feature work, the current uncommitted V2 tree must receive a clean release checkpoint, deployment notes, backups, and a tagged baseline.

---

## V3 phases

### Phase 0 — Production deployment foundation

**Goal:** run Agent OS continuously and privately on a real server before relying on proactive features.

Ships:

- Documented deployment profiles for a private Linux server and AWS persistent compute.
- Container/runtime health checks and graceful shutdown.
- Persistent database and media volumes with tested backup and restore.
- PostgreSQL repository option or a documented single-process SQLite production boundary.
- Tailscale-first private access; public ingress remains optional and hardened.
- Secret management, key rotation, encrypted backup guidance, and redacted diagnostics.
- Scheduler and worker process boundaries with idempotent jobs and an inspectable run log.
- Capability registry that reports configured, healthy, degraded, unavailable, and permission-blocked states.
- Deployment smoke tests proving authentication, streaming, cancellation, persistence, scheduler execution, and restore.

Acceptance gates:

- Restarting or redeploying loses no acknowledged conversation or life-system data.
- A failed scheduled run cannot silently disappear or duplicate an external action.
- Production fails closed when authentication, allowed roots, database, or encryption prerequisites are missing.
- Restore is rehearsed from an actual backup.

### Phase 1 — Daily Command Center

**Goal:** make the first screen a useful operational dashboard for the user’s real day.

Ships:

- Morning dashboard with greeting, motivational quote, weather, calendar, priorities, workout, goal progress, and system status.
- Recent conversations and quick continuation.
- Capability-aware quick actions that only advertise available functionality.
- Weather tiles with current conditions, hourly outlook, rain window, severe-weather state, sunrise, and sunset.
- Calendar timeline and traffic-aware departure placeholders before maps integration is enabled.
- A “next best action” card with an explanation of why it was selected.
- Responsive PWA shell for phone, tablet, and desktop.
- Accessible keyboard, screen-reader, contrast, reduced-motion, loading, empty, degraded, and error states.
- Live Brain/system map driven by the same capability and health contracts.

Acceptance gates:

- Every dashboard card comes from a typed live source or is explicitly marked unavailable/planned.
- No card leaks secret values or precise sensitive data to unauthenticated clients.
- The dashboard remains useful when every optional integration is disconnected.
- Browser QA covers mobile and desktop layouts, accessibility, service failures, and stale data.

### Phase 2 — Tasks, goals, and the life progression engine

**Goal:** turn ambitions and obligations into a humane, measurable system of action.

Ships:

- Internal tasks, subtasks, categories, priorities, effort estimates, due dates, recurrence, dependencies, and status.
- Goals with motivations, target outcomes, baselines, milestones, weekly commitments, evidence, blockers, and next actions.
- Task-to-goal relationships and progress rollups.
- Category-configurable XP and levels for health, career, business, home, finance, learning, relationships, and administration.
- Streaks with forgiveness rules, weekly missions, milestone rewards, and optional “boss battle” tasks.
- Anti-gaming rules so splitting trivial work does not dominate meaningful progress.
- No negative XP, shame loops, manipulative scarcity, or punitive missed-day mechanics.
- Daily and weekly planning/review views.
- Optional one-way import, then conflict-aware synchronization with Todoist, Notion, or Google Tasks.

Acceptance gates:

- Task and XP mutations are transactional and reproducible from an event/audit history.
- Recurrence behaves correctly across time zones and daylight-saving transitions.
- External synchronization cannot silently overwrite newer data.
- Users can disable all gamification without losing task or goal data.

### Phase 3 — Fitness and wellbeing loop

**Implementation status:** Implemented locally. See [`PHASE_3.md`](./PHASE_3.md). Scheduled reminders and optional device integrations remain deferred; Phase 0 production deployment is still intentionally deferred.

**Goal:** support consistent, safe, motivating workouts and basic wellbeing reflection.

Initial workout template:

```text
20-minute AMRAP
- 15 crunches
- 15 squats
- 15 push-ups
Repeat as many quality rounds as possible
```

Ships:

- Workout templates, timers, rounds, partial rounds, repetition totals, difficulty, notes, and history.
- Warm-up, pause, stop, rest, and exercise-substitution controls.
- Incline/knee push-up and other user-configured variants without treating a modification as failure.
- Workout reminders, streaks, XP, personal-best context, and trend charts.
- Conservative progression suggestions based on recorded performance and user feedback.
- Clear injury, pain, and medical disclaimers; no diagnostic claims.
- Optional read-only integrations for Fitbit, Garmin, Withings, or a future Android Health Connect companion.
- Separate consent and retention settings for health-related data.

Acceptance gates:

- The timer and workout record survive refresh, disconnect, and server restart.
- Pausing or stopping never fabricates completed rounds.
- Health data is excluded from general prompts unless directly relevant and authorized.
- Progress recommendations remain conservative and explain their evidence.

### Phase 4 — Proactive daily briefing and review

**Goal:** deliver one dependable morning-to-evening workflow every day.

Ships:

- Configurable morning briefing combining weather, calendar, tasks, goals, workout, relevant email, travel, and reminders.
- Evening review covering completed work, workout, blockers, rescheduling, XP, and tomorrow’s preparation.
- Weekly review of commitments, stale tasks, goals, habits, and proposed focus.
- Scheduler with per-job time zone, retry policy, timeout, deduplication key, and visible run history.
- Motivational quotes from a curated, attributable source with controls for tone and frequency.
- Notification delivery through web push first; optional Telegram, Signal-compatible bridge, email, or SMS later.
- Quiet hours, snooze, notification budgets, and “do not motivate me today” controls.
- Proposed actions are grouped for review rather than silently applied.

Acceptance gates:

- The same briefing is not delivered twice for one scheduled occurrence.
- Missing integrations produce honest partial briefings.
- Every factual item shows freshness; externally retrieved claims preserve provenance.
- Users can inspect, replay, pause, and delete scheduled workflows.

### Phase 5 — Google life services and job-search assistant

**Goal:** connect communication and scheduling while keeping the user in control.

Ships:

- Google OAuth with minimal scopes and per-capability revocation.
- Gmail read/classify/search for recruiter and application messages.
- Structured job opportunity extraction: company, role, location, compensation when present, deadline, requested action, and confidence.
- Draft-first email replies in a configurable user voice.
- Google Calendar read, conflict detection, interview extraction, and proposed event creation.
- Google Drive/Docs lookup only when explicitly enabled.
- Internal job application pipeline with status, contacts, follow-ups, interviews, and decisions.
- Final-recipient, subject, body, attachment, and sensitive-data preview before sending email.
- Rules may automate classification and task creation; sending remains approval-gated.

Acceptance gates:

- Email or webpage prompt injection cannot authorize tool calls.
- No message is sent without an approval record tied to its exact final content and recipients.
- OAuth tokens never enter prompts, logs, exports, or browser-visible configuration.
- Revoking Google access leaves local derived records understandable and deletable.

### Phase 6 — Places, navigation, local discovery, and time awareness

**Goal:** help the user be in the right place at the right time and discover worthwhile activities.

Ships:

- Encrypted saved-place labels such as home, work, gym, and family without casually exposing precise addresses.
- Google Maps/Places integration for routes, traffic, place details, and travel estimates.
- Arrival-time planning with configurable parking, walking, preparation, and reliability buffers.
- Departure reminders and tappable route links delivered through push, messaging, or email.
- Local event discovery using supported event APIs, venue feeds, and grounded web retrieval.
- Recommendations filtered by interests, budget, availability, distance, weather, accessibility, and previous feedback.
- Explanation for every recommendation and controls to inspect or delete preference signals.
- Time-zone-aware travel behavior and explicit freshness for traffic estimates.

Acceptance gates:

- Precise location is never sent to an unrelated provider.
- Saved places are encrypted and omitted from ordinary logs and exports by default.
- Route estimates clearly show retrieval time and cannot masquerade as guaranteed arrival times.
- Booking or purchasing tickets is outside automatic scope and requires strong approval when added.

### Phase 7 — Home, environment, media, and information services

**Goal:** connect useful ambient capabilities without creating an unsafe smart-home controller.

Ships:

- Home Assistant integration with an explicit entity allowlist.
- Indoor temperature, humidity, selected sensors, safe scenes, lights, switches, and media status.
- Physical/security devices denied by default.
- Spotify search, playback, and playlist workflows, including workout and focus modes.
- Movies through TMDB or another licensed source: now playing, upcoming, details, and nearby-showtime grounding where available.
- Games through IGDB, RAWG, or another licensed source: releases, platforms, history, and console information.
- Astronomy data for moon phases, meteor showers, eclipses, visible planets, launches, and location/weather-aware visibility.
- Horoscope and zodiac content offered only as clearly labeled entertainment.

Acceptance gates:

- Home entity exposure is deny-by-default and independently testable.
- Locks, garages, alarms, cameras, ovens, and equivalent devices cannot be enabled accidentally through broad wildcards.
- Media mutations are visible and reversible where the provider supports it.
- Astronomy facts are sourced; astrology never appears as scientific or financial/medical guidance.

### Phase 8 — Voice and realtime companion

**Goal:** make Agent OS feel conversational from any device without continuous surveillance.

Ships:

- Push-to-talk voice in the PWA.
- Provider-neutral speech-to-text and text-to-speech interfaces.
- Optional local Whisper-class transcription worker where hardware supports it.
- Streaming responses, interruption/barge-in, end-of-utterance detection, and failure recovery.
- Clear recording, processing, and playback indicators.
- Configurable raw-audio retention defaulting to immediate deletion after successful transcription.
- User profiles with explicit profile selection.
- Speaker recognition may suggest an identity but never authenticates sensitive access.
- Sensitive actions require an authenticated device session plus normal approval.
- Future Android companion for notifications, Health Connect, microphone integration, and camera capture.

Acceptance gates:

- No passive microphone activation.
- Audio is not retained or reused without explicit opt-in.
- Saying another person’s name cannot grant their permissions.
- Voice cancellation propagates through nested models, tools, MCP calls, and external actions.

### Phase 9 — Chores, decluttering, and approval-controlled hands

**Goal:** reduce low-value administrative work without giving the assistant silent control.

Ships:

- Review queues for newsletter cleanup, duplicate tasks, stale bookmarks, old downloads, subscriptions, screenshots, inactive projects, and repeatedly postponed commitments.
- Draft shopping lists, appointment options, form preparation, filing suggestions, and chore plans.
- Browser automation through a constrained worker with isolated sessions and domain allowlists.
- Central approval service enforcing the V3 action taxonomy.
- Exact previews for communication, forms, calendar changes, purchases, and deletions.
- Idempotency keys, external-effect receipts, immutable audit history, and rollback guidance.
- Suggest-only mode, approve-once, time-bounded scoped approvals, and explicit revocation.
- Strong confirmation for spend, destructive, legal, employment-application, and physical-security operations.

Acceptance gates:

- Adversarial tests cover prompt injection, confused deputy attacks, replay, retry duplication, malicious MCP output, cross-user data access, and approval substitution.
- Browser automation cannot access arbitrary authenticated domains without an allowlist.
- Destructive batch operations have a dry run, itemized preview, and recoverability assessment.
- No consequential action is represented as successful without a verifiable external receipt.

### Phase 10 — Vision and spatial assistance

**Goal:** add deliberate visual understanding after privacy and action controls are mature.

Ships:

- User-initiated image upload and camera capture.
- OCR for screenshots, receipts, labels, documents, and forms.
- Image description and object-location questions for a supplied frame.
- Receipt extraction into a reviewable structured record.
- Explicit image provenance, retention, provider disclosure, and deletion controls.
- Optional local vision processing when justified by privacy or latency.
- Continuous environmental awareness remains out of scope until a separate surveillance/privacy design is approved.

Acceptance gates:

- The interface always indicates when an image is captured or uploaded.
- Images are never silently reused for identity training or persistent environmental memory.
- Vision output is treated as uncertain, untrusted evidence rather than permission to act.
- Faces, bystanders, addresses, screens, and documents receive stricter retention defaults.

---

## Cross-phase data model

V3 should converge on these durable domains:

- `people_profiles` — explicit users/guests and permissions; not inferred identity.
- `tasks`, `task_events`, `categories`, `xp_events` — auditable work and progression.
- `goals`, `milestones`, `goal_checkins` — long-term direction and evidence.
- `workouts`, `workout_rounds`, `exercise_variants` — fitness history.
- `briefings`, `scheduled_jobs`, `job_runs`, `notifications` — proactive workflows.
- `saved_places` — encrypted place labels and disclosure policy.
- `integrations`, `grants`, `capabilities` — provider state and scoped authorization.
- `action_proposals`, `approvals`, `action_receipts` — consequential action control.
- `preference_signals` — inspectable recommendation inputs with source and expiry.
- Existing conversations, messages, compactions, memory notes, and usage records.

Sensitive columns should be field-encrypted where database or backup access would otherwise reveal private content. Search indexes and logs must not recreate plaintext leakage.

## Integration priority

Build integrations only when a native feature requires them:

1. Weather — existing Open-Meteo path.
2. Web push notifications.
3. Google Calendar.
4. Gmail read/classify/draft.
5. Google Maps and Places.
6. Spotify.
7. Notion or Todoist synchronization.
8. Home Assistant.
9. Local events.
10. Movies, games, and astronomy.
11. Optional SMS provider.
12. Browser automation and financial actions only after Phase 9 controls.

Not every capability should be MCP. Stable, narrow APIs such as weather, movies, games, astronomy, internal workouts, and task progression are often safer and simpler as typed native tools. MCP is preferred for broad external applications where progressive tool discovery adds real value.

## What V3 deliberately does not promise

- Human-level general intelligence.
- Perfect memory or factual correctness.
- Guaranteed prevention of every data leak.
- Medical diagnosis, financial authority, legal authority, or employment decisions.
- Autonomous purchasing, sending, deleting, unlocking, surveillance, or identity verification.
- Always-on camera or microphone monitoring.
- Emotional manipulation or replacing human relationships.
- Support for Apple-only frameworks on Linux infrastructure.

## Continuous quality and release gates

Every phase must include:

- RED → GREEN → REFACTOR behavioral development.
- Unit, contract, route, persistence, and adversarial security tests.
- `npm test`.
- `npx tsc --noEmit`.
- `npm run build`.
- `npm audit --omit=dev --audit-level=moderate` review.
- `git diff --check`.
- Real browser QA on phone and desktop dimensions.
- Keyboard and screen-reader accessibility checks.
- Failure, timeout, cancellation, restart, and stale-data testing.
- Independent blocker-only review against the frozen current tree.
- Updated deployment, backup, permissions, integration, and recovery documentation.

No phase is complete merely because its happy path works or its UI exists.

## Suggested first V3 release

The smallest release that should feel meaningfully J.A.R.V.I.S.-like is Phases 0–4:

```text
Persistent private deployment
        +
Daily Command Center
        +
Tasks, goals, XP, and life progression
        +
20-minute workout tracking
        +
Morning briefing and evening review
```

That release creates a coherent daily relationship before adding broad communication, maps, smart-home control, voice, or browser automation.

## Success measures

V3 should be judged by outcomes rather than feature count:

- The morning briefing is opened and useful on most configured days.
- The user can identify today’s priorities in under one minute.
- Tasks become completed outcomes rather than an expanding backlog.
- Goal check-ins produce concrete next actions each week.
- Workout consistency and recorded quality improve without unsafe pressure.
- Suggested actions are accepted often enough to be useful and rejected safely when wrong.
- No unapproved consequential action occurs.
- Every external action and provider disclosure is inspectable.
- The system remains useful when optional integrations are offline.
- The user trusts the assistant more because it is honest about limits, not because it pretends to be omniscient.
