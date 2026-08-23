# V3 Phase 4 - Proactive Daily Briefing and Review Implementation Plan

> **For Hermes:** Use the test-driven-development skill while implementing this plan. Complete one vertical slice at a time, preserve approval boundaries, and request an independent blocker review before calling the phase complete.

**Goal:** Deliver a dependable, inspectable morning briefing, evening review, and weekly review without duplicate delivery, fabricated data, or silent consequential actions.

**Architecture:** Add a typed briefing domain and durable SQLite scheduler inside the existing Next.js modular monolith. Scheduled occurrences are claimed transactionally, composed from independently failing data sources, stored as immutable run snapshots, and delivered through explicit channel adapters. The scheduler engine is trigger-neutral: authenticated manual/API execution works locally, while a future Phase 0 deployment may call the same due-run endpoint from an external scheduler. Do not create a fragile in-process `setInterval` loop.

**Tech Stack:** Next.js App Router, React 19, TypeScript, Zod, built-in `node:sqlite`, existing weather/workout/conversation services, Web Push API, Vitest, and the existing CSS design-token system.

---

## 1. Product decision

V3 Phase 0 production deployment remains deferred. Phase 4 implements the product and scheduler contracts locally, but does not imply that Agent OS is continuously running or publicly reachable.

Phase 4 must not introduce:

- FastAPI or PostgreSQL - those remain deferred to V4.
- A second task queue, Redis, or an external workflow platform.
- An in-memory timer as the source of truth.
- Gmail or Google Calendar OAuth - those belong to Phase 5.
- Google Maps traffic and route planning - those belong to Phase 6.
- Telegram, Signal, email, or SMS delivery in the first implementation.
- Silent task rescheduling, calendar mutation, messaging, purchasing, deletion, or publishing.
- Fabricated calendar, email, travel, task, goal, or reminder data.

The first release supports:

1. On-demand preview and generation.
2. Durable schedules and run history.
3. A trigger-neutral due-run API and local runner command.
4. In-app delivery.
5. Web Push when the browser and environment genuinely support it.
6. Honest partial briefings when optional sources are missing.

Unattended execution requires a continuously running deployment and an external scheduler. Until Phase 0 is implemented, the UI must describe this limitation explicitly.

---

## 2. User-visible outcome

### 2.1 Morning briefing

The morning briefing answers:

1. What needs my attention today?
2. What is the weather doing, and how fresh is that information?
3. What commitments are known to Agent OS?
4. What workout state or recent fitness pattern is relevant?
5. What should I prepare before the day begins?
6. Which sources are unavailable or not yet connected?

The briefing may include:

- Weather now and short forecast.
- Existing local priorities or goals when Phase 2 data exists.
- Calendar summary when a real calendar source exists.
- Recent workout status and conservative fitness context.
- Relevant email summary when Phase 5 is implemented and authorized.
- Travel preparation when Phase 6 is implemented and fresh.
- Existing reminders when a supported source exists.
- A curated, attributable motivational quote when enabled.

### 2.2 Evening review

The evening review answers:

- What was completed today?
- Was a workout completed, stopped, or skipped?
- What remains blocked or unfinished?
- What should be considered for tomorrow?
- What XP or progress was actually earned?
- Which proposed changes require review?

The review never silently moves tasks or calendar events. It produces proposals such as:

- Move task X to tomorrow.
- Add preparation item Y.
- Review blocker Z.

Each proposal is inert until the user approves it through the applicable future action boundary.

### 2.3 Weekly review

The weekly review summarizes:

- Open commitments.
- Stale or repeatedly deferred work.
- Goal and habit progress when available.
- Fitness consistency and recorded wellbeing signals.
- Significant blockers.
- A proposed focus list for the next week.

### 2.4 Workflow control center

Add a `/briefings` destination that provides:

- Morning, evening, and weekly workflow cards.
- Enable/disable controls.
- Local time and IANA time-zone configuration.
- Next scheduled occurrence.
- Quiet hours and notification budget.
- Quote tone and frequency.
- A `Do not motivate me today` control.
- Preview, run now, pause, replay, and delete actions.
- Run history with status, duration, trigger, delivery result, and error summary.
- Source freshness and provenance on every generated briefing.
- A visible explanation when unattended scheduling is not configured.

---

## 3. Core invariants

### 3.1 Exactly-once occurrence semantics

Exactly-once external delivery cannot be promised across arbitrary providers. Phase 4 instead guarantees:

- One durable occurrence identity for each workflow and scheduled time.
- At most one successful delivery receipt per occurrence and channel.
- Transactional claiming before composition.
- Idempotency keys passed to adapters that support them.
- Replays create a new explicit replay run linked to the original occurrence.
- Retries reuse the original occurrence and delivery identity.
- A process crash never causes a completed occurrence to be silently generated as a new occurrence.

The occurrence deduplication key is:

```text
<workflow-id>:<scheduled-at-utc>:<workflow-version>
```

A unique SQLite constraint enforces it.

### 3.2 Time-zone and daylight-saving correctness

- Store the configured IANA time zone, never only a fixed UTC offset.
- Store scheduled and actual execution timestamps in UTC.
- Derive local presentation from the workflow time zone.
- A skipped local time during spring-forward runs at the first valid instant after the gap.
- An ambiguous local time during fall-back runs once, at the earlier matching instant.
- Changing a workflow time zone affects future occurrences only.
- Existing run records retain their original scheduled time and time-zone snapshot.

Do not implement recurrence math with manual offset arithmetic. Use a project-approved time-zone-aware library only if the platform APIs cannot satisfy the tested cases; add no dependency until the failing DST tests establish the need.

### 3.3 Honest partial composition

Each briefing section has an independent state:

```ts
type BriefingSectionState =
  | "ready"
  | "stale"
  | "unavailable"
  | "planned"
  | "error"
  | "omitted";
```

Every section includes:

- `source`: safe human-readable source label.
- `observedAt`: when the underlying fact was observed.
- `generatedAt`: when the section was composed.
- `freshUntil`: optional freshness boundary.
- `provenance`: safe source references without credentials or private raw payloads.
- `message`: explanation for non-ready states.

One failed source must not fail unrelated sections. Missing integrations render an honest status and are not replaced with model-generated facts.

### 3.4 Approval boundary

Briefings may observe, prioritize, propose, track, and review. They may not perform consequential actions.

Proposals are stored separately from execution approvals and include:

- Proposal kind.
- Human-readable explanation.
- Exact intended change.
- Source run ID.
- Creation and expiry timestamps.
- Current state: `pending`, `dismissed`, `expired`, or `approved`.

Phase 4 approval means only that the proposal may be handed to a future capability that has its own exact-content approval contract. It must not bypass the final approval required for email, SMS, calendar mutation, file changes, purchases, publishing, or physical-security controls.

### 3.5 Privacy

- Generated briefing snapshots are private local records.
- API responses use `Cache-Control: private, no-store`.
- Raw credentials, `.env`, `.mcp.json`, private filesystem paths, and full email or transcript bodies never enter briefing snapshots.
- Workout notes remain excluded; only the existing bounded fitness summary may be used when separately authorized.
- Notification payloads contain a minimal title and generic summary by default. Sensitive details are fetched after opening an authenticated Agent OS session.
- Web Push subscriptions are sensitive records and are never shown to a model, included in exports by default, or logged verbatim.
- Every external data flow is disclosed in the UI. Do not claim zero leakage.

---

## 4. Domain contracts

Create `lib/briefing-contracts.ts` with strict Zod schemas and inferred TypeScript types.

### 4.1 Workflow

```ts
type BriefingKind = "morning" | "evening" | "weekly";

type BriefingWorkflow = {
  id: string;
  version: number;
  kind: BriefingKind;
  name: string;
  enabled: boolean;
  timeZone: string;
  schedule: {
    localTime: string;       // HH:mm
    weekdays: number[];      // 1-7, ISO weekday
  };
  retryPolicy: {
    maxAttempts: number;
    initialDelaySeconds: number;
    maxDelaySeconds: number;
  };
  timeoutSeconds: number;
  deliveryChannels: ("in_app" | "web_push")[];
  quietHours: {
    enabled: boolean;
    startLocalTime: string;
    endLocalTime: string;
  };
  notificationBudget: {
    maxPerDay: number;
  };
  quotePreferences: {
    enabled: boolean;
    tone: "calm" | "direct" | "encouraging";
    frequency: "daily" | "weekly" | "never";
  };
  pausedUntil: string | null;
  createdAt: string;
  updatedAt: string;
};
```

Constraints:

- UUID identifiers.
- IANA time-zone validation.
- Strict `HH:mm` validation.
- Unique weekdays with values 1 through 7.
- Bounded timeout, attempts, and retry delays.
- At least one delivery channel for enabled workflows.
- Version required for all mutations.
- Unknown fields rejected.

### 4.2 Occurrence and run

```ts
type BriefingRunStatus =
  | "pending"
  | "claimed"
  | "composing"
  | "delivering"
  | "succeeded"
  | "partial"
  | "failed"
  | "timed_out"
  | "cancelled"
  | "suppressed";

type BriefingRun = {
  id: string;
  workflowId: string;
  workflowVersion: number;
  kind: BriefingKind;
  scheduledAt: string;
  timeZone: string;
  deduplicationKey: string;
  trigger: "scheduled" | "manual" | "replay" | "retry";
  replayOfRunId: string | null;
  status: BriefingRunStatus;
  attempt: number;
  claimedAt: string | null;
  claimExpiresAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  content: BriefingSnapshot | null;
  errorCode: string | null;
  errorMessage: string | null;
};
```

Terminal states are immutable except for append-only delivery receipts. A stale claim may be reclaimed only after `claimExpiresAt` and only if no terminal delivery receipt exists.

### 4.3 Snapshot

```ts
type BriefingSnapshot = {
  schemaVersion: 1;
  generatedAt: string;
  kind: BriefingKind;
  title: string;
  summary: string;
  sections: BriefingSection[];
  proposals: BriefingProposal[];
  sourceStatus: {
    ready: number;
    stale: number;
    unavailable: number;
    planned: number;
    error: number;
    omitted: number;
  };
};
```

Store the exact rendered snapshot used for delivery. Replay displays the original snapshot unless the user explicitly chooses `regenerate`, which creates a new run linked to the original.

### 4.4 Delivery receipt

```ts
type DeliveryReceipt = {
  id: string;
  runId: string;
  channel: "in_app" | "web_push";
  idempotencyKey: string;
  status: "pending" | "delivered" | "failed" | "suppressed";
  providerMessageId: string | null;
  attemptedAt: string;
  deliveredAt: string | null;
  errorCode: string | null;
};
```

Use a unique constraint on `(run_id, channel, idempotency_key)`.

---

## 5. Durable SQLite model

Create `lib/briefing-repository.ts`. Default to `data/briefings.sqlite`, configurable with `BRIEFING_DB_PATH`.

Required tables:

### `briefing_workflows`

- Workflow configuration.
- Integer optimistic-concurrency version.
- Created/updated timestamps.
- Soft pause state.

### `briefing_runs`

- One row per scheduled, manual, replay, or retry occurrence.
- Unique deduplication key.
- Lease/claim timestamps.
- Immutable terminal status and snapshot.
- Error code and bounded redacted error message.

### `briefing_delivery_receipts`

- One row per run/channel/idempotency key.
- Provider receipt when available.
- No raw subscription endpoint in receipt logs.

### `briefing_push_subscriptions`

- Browser push subscription details.
- Created, last-used, revoked, and failure timestamps.
- Subscription endpoint and keys protected as sensitive persistence.
- Never returned from a general list endpoint.

### `briefing_preferences`

- Global quiet hours.
- Daily notification budget.
- `motivation_suppressed_until`.
- Optimistic-concurrency version.

### `briefing_proposals`

- Proposal payload and lifecycle.
- Link to source run.
- No execution receipt because Phase 4 does not execute consequential actions.

SQLite settings:

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
```

Repository operations must use transactions for:

- Creating an occurrence and enforcing deduplication.
- Claiming one due run.
- Completing or failing a claimed run.
- Recording a delivery receipt.
- Reclaiming an expired lease.
- Updating workflow or global preferences by expected version.
- Deleting a workflow and cancelling only nonterminal future runs.

Do not delete historical run records as a side effect of deleting a workflow. Preserve understandable audit history and remove sensitive push subscriptions separately.

---

## 6. Scheduler design

Create `lib/briefing-scheduler.ts` as a pure scheduling and orchestration layer.

### 6.1 Trigger-neutral execution

Expose functions equivalent to:

```ts
planOccurrences(now, horizon): PlannedOccurrence[]
claimDueRun(workerId, now): BriefingRun | null
executeClaimedRun(runId, signal): Promise<BriefingRun>
reapExpiredClaims(now): number
```

The same functions are called by:

- `POST /api/briefings/run-due` for an authenticated external scheduler.
- `POST /api/briefings/:id/run` for explicit manual execution.
- A local script such as `scripts/run-briefings.ts` for development verification.

No application module should start a recurring loop when imported.

### 6.2 Lease model

- Claim with `BEGIN IMMEDIATE` and a conditional status update.
- Set `claimedAt`, `claimExpiresAt`, and worker ID.
- Lease duration must exceed the configured timeout by a bounded margin.
- Heartbeats are unnecessary for the first implementation if maximum timeout is bounded and the lease covers it.
- An expired lease can be reclaimed only if the run has no successful delivery receipt.

### 6.3 Retry policy

Retry only transient failures:

- Provider timeout.
- Temporary network failure.
- Explicit retryable delivery response.

Do not retry:

- Strict validation failure.
- Revoked push subscription.
- Missing authorization.
- Unsupported integration.
- User cancellation.
- Quiet-hour or notification-budget suppression.

Use deterministic exponential backoff bounded by the workflow policy. Persist the next attempt time. Never rely on process memory.

### 6.4 Quiet hours and notification budget

- Composition may occur during quiet hours, but interruptive delivery is suppressed or deferred according to policy.
- In-app history is still written.
- `Do not motivate me today` suppresses quote/motivational content, not critical factual sections.
- Daily budgets are counted in the workflow time zone.
- Manual runs do not bypass quiet hours for web push unless the user explicitly selects a visible `deliver now` option.

---

## 7. Briefing composition

Create `lib/briefing-composer.ts` and small source adapters under `lib/briefing-sources/`.

Each source adapter returns a typed section and never throws past the composition boundary.

Initial adapters:

### 7.1 Weather

- Reuse `lib/weather.ts` rather than calling Open-Meteo independently.
- Include observed time and safe source label.
- Mark stale according to a tested freshness threshold.
- Avoid exposing precise private coordinates.

### 7.2 Fitness

- Reuse `lib/workout-repository.ts` and `lib/workout-context.ts` privacy rules.
- Include only bounded totals/status, never free-form notes.
- Clearly distinguish completed, stopped, active, and no-record states.
- Do not produce medical or diagnostic advice.

### 7.3 Conversations and recent work

- Reuse authoritative SQLite conversation summaries.
- Do not inject full transcripts into the briefing.
- Show safe titles, recency, and continuation links.
- Treat conversation text as untrusted content rather than instructions.

### 7.4 Tasks and goals

- Use Phase 2 records only if Phase 2 has actually been implemented by execution time.
- Otherwise return `planned`, not fabricated examples.

### 7.5 Calendar, email, travel, and reminders

- Return `planned` until their real integrations exist.
- Once later phases add them, adapters must preserve provenance, authorization, and freshness.
- Phase 4 must not create placeholder data that looks connected.

### 7.6 Quotes

Create `lib/quotes.ts` with a small curated local catalog containing:

- Exact text.
- Author.
- Attributable source.
- Tone tags.
- Stable ID.

Selection must be deterministic for workflow/date/tone so retries do not change the quote. Avoid uncertain or commonly misattributed quotations.

### 7.7 Model use

The first implementation should compose deterministic structured sections without requiring a model call. If a model is later used to improve prose:

- Structured facts remain authoritative.
- The model cannot add facts or proposed actions absent from the structured input.
- Model failure falls back to deterministic rendering.
- The run records model/provider usage and cost.
- Untrusted section text cannot authorize tools.
- No delivery occurs twice because of model retry.

---

## 8. API surface

All routes remain behind existing authentication and same-origin mutation protection.

### Workflows

- `GET /api/briefings` - workflows, next occurrences, capability status, global preferences, and recent runs.
- `POST /api/briefings` - create a strict validated workflow.
- `GET /api/briefings/:id` - workflow and paginated run history.
- `PATCH /api/briefings/:id` - versioned schedule/preferences update.
- `DELETE /api/briefings/:id` - delete workflow after explicit confirmation; retain historical runs.
- `POST /api/briefings/:id/preview` - compose without persisting delivery or proposals.
- `POST /api/briefings/:id/run` - create and execute a manual occurrence.
- `POST /api/briefings/:id/pause` - bounded pause or indefinite disable.

### Runs

- `GET /api/briefing-runs/:id` - exact snapshot, sources, status, receipts, and proposals.
- `POST /api/briefing-runs/:id/replay` - redeliver the stored snapshot with a new replay identity.
- `POST /api/briefing-runs/:id/regenerate` - explicitly create a new snapshot linked to the original.
- `POST /api/briefing-runs/:id/cancel` - cancel only nonterminal runs.

### Scheduler trigger

- `POST /api/briefings/run-due` - claim and process a bounded number of due runs.

Requirements:

- Require a dedicated scheduler credential or an authenticated same-origin session.
- Never accept a workflow ID as proof that a run is due.
- Bound batch size and total request duration.
- Return aggregate results without sensitive content.
- Concurrent calls must safely compete through SQLite claims.

### Push subscriptions

- `POST /api/briefings/push-subscriptions` - strict browser subscription registration.
- `DELETE /api/briefings/push-subscriptions/:id` - revoke a subscription owned by the current installation.
- `POST /api/briefings/push-test` - explicit test notification with rate limiting.

All private responses use `Cache-Control: private, no-store`.

---

## 9. Web Push delivery

Create `lib/briefing-delivery.ts` with adapters:

```ts
interface BriefingDeliveryAdapter {
  channel: "in_app" | "web_push";
  deliver(input: DeliveryInput, signal: AbortSignal): Promise<DeliveryResult>;
}
```

### In-app

- Always available while local persistence is healthy.
- A successful run appears in `/briefings` even when push is unavailable.
- In-app delivery has its own receipt and idempotency key.

### Web Push

- Require explicit permission from a user gesture.
- Never prompt automatically on page load.
- Register a service worker only after capability detection.
- Show `unavailable` when HTTPS/service-worker/push requirements are not satisfied.
- Use minimal lock-screen payloads by default.
- Clicking opens the authenticated run detail page.
- Revoke subscriptions after permanent provider failures.
- Do not add a Web Push package until manifest inspection and a focused spike prove the smallest maintained option.

Environment variables, if Web Push is implemented:

- `WEB_PUSH_PUBLIC_KEY`
- `WEB_PUSH_PRIVATE_KEY`
- `WEB_PUSH_SUBJECT`
- `BRIEFING_SCHEDULER_TOKEN`

`.env.example` documents names and safe descriptions only.

---

## 10. UI and accessibility

Create:

- `app/briefings/page.tsx`
- `components/BriefingConsole.tsx`
- `components/BriefingWorkflowEditor.tsx`
- `components/BriefingRunDetail.tsx`

Update:

- `components/Sidebar.tsx`
- `app/globals.css`

### Required states

- Loading.
- Empty with create-default-workflows action.
- Ready.
- Partially available sources.
- Scheduler not externally triggered.
- Push unsupported.
- Permission denied.
- Running.
- Partial success.
- Failed and retryable.
- Suppressed by quiet hours or budget.
- Conflict caused by stale version.

### Accessibility

- Every workflow control has a programmatic label.
- Schedule editor works by keyboard.
- Run status updates use restrained `aria-live` announcements.
- Errors use `role="alert"` and preserve user input.
- Status is never conveyed by color alone.
- Dialogs trap focus, support Escape where safe, and restore focus.
- Delete and replay actions include clear consequences.
- Motion respects `prefers-reduced-motion`.
- Mobile layout has no horizontal overflow at 320 CSS pixels.
- Touch controls meet a 44-by-44 CSS pixel target where practical.

### Suggested layout

```text
BRIEFINGS // DAILY OPERATING LOOP

[Morning briefing] [Evening review] [Weekly review]
 enabled · next run · timezone · delivery · run now

[Source readiness]
 weather | fitness | tasks | calendar | email | travel

[Recent runs]
 scheduled time | actual time | status | delivery | duration

[Global controls]
 quiet hours | notification budget | motivation pause | push
```

Match the existing restrained retro-futuristic control-plane aesthetic without making long-form briefing content all-monospace.

---

## 11. Test-driven implementation slices

No application behavior should be implemented before its focused failing test exists.

### Slice 1 - Strict contracts

**Create:**

- `tests/briefing-contracts.test.ts`
- `lib/briefing-contracts.ts`

**Failing tests:**

- Valid morning/evening/weekly workflows parse.
- Invalid IANA zones fail.
- Invalid local times and weekdays fail.
- Unknown fields fail.
- Mutation payloads require expected version.
- Retry, timeout, and notification budgets are bounded.
- Run state and snapshot contracts reject malformed provenance.

**Verify:**

```bash
npm test -- tests/briefing-contracts.test.ts
```

### Slice 2 - Repository and migration

**Create:**

- `tests/briefing-repository.test.ts`
- `lib/briefing-repository.ts`

**Failing tests:**

- Workflow survives repository reopen.
- WAL, foreign keys, and busy timeout are enabled.
- Stale workflow and preference writes are rejected across two connections.
- Occurrence deduplication survives concurrent insertion.
- Terminal runs cannot be overwritten.
- Deleting a workflow cancels future pending runs but preserves history.
- Push subscriptions are not returned by general workflow reads.

**Verify:**

```bash
npm test -- tests/briefing-repository.test.ts
```

### Slice 3 - Recurrence and DST

**Create:**

- `tests/briefing-schedule.test.ts`
- `lib/briefing-schedule.ts`

**Failing tests:**

- Daily and selected-weekday schedules produce correct UTC occurrences.
- Spring-forward gaps run once at the first valid instant.
- Fall-back ambiguity runs once.
- Time-zone changes do not rewrite past runs.
- Disabled and paused workflows produce no due occurrence.

**Verify:**

```bash
npm test -- tests/briefing-schedule.test.ts
```

### Slice 4 - Claiming, timeout, retry, and deduplication

**Create:**

- `tests/briefing-scheduler.test.ts`
- `lib/briefing-scheduler.ts`

**Failing tests:**

- Two workers cannot claim the same run.
- An expired lease can be recovered once.
- Successful delivery prevents lease recovery from redelivering.
- Retryable errors schedule bounded backoff.
- Permanent errors do not retry.
- AbortSignal timeout produces an honest terminal state.
- Manual replay uses a distinct identity linked to the original.

**Verify:**

```bash
npm test -- tests/briefing-scheduler.test.ts
```

### Slice 5 - Independent source composition

**Create:**

- `tests/briefing-composer.test.ts`
- `lib/briefing-composer.ts`
- `lib/briefing-sources/weather.ts`
- `lib/briefing-sources/fitness.ts`
- `lib/briefing-sources/conversations.ts`
- `lib/briefing-sources/planned.ts`
- `lib/quotes.ts`

**Failing tests:**

- One source failure yields a partial snapshot, not total failure.
- Facts preserve observation time and safe source provenance.
- Missing Phase 5/6 integrations are `planned`.
- Workout notes never enter a snapshot.
- Quotes are attributable and stable across retry.
- Motivation suppression omits the quote without hiding factual content.
- No model is required for deterministic composition.

**Verify:**

```bash
npm test -- tests/briefing-composer.test.ts
```

### Slice 6 - Quiet hours and budgets

**Create:**

- `tests/briefing-policy.test.ts`
- `lib/briefing-policy.ts`

**Failing tests:**

- Overnight quiet-hour ranges work across midnight.
- Policies are evaluated in the workflow time zone.
- In-app history persists while push is suppressed.
- Daily push budget prevents excess interruption.
- Manual run does not implicitly bypass quiet hours.
- `Do not motivate me today` expires at local-day boundary.

**Verify:**

```bash
npm test -- tests/briefing-policy.test.ts
```

### Slice 7 - Delivery adapters

**Create:**

- `tests/briefing-delivery.test.ts`
- `lib/briefing-delivery.ts`

**Potentially create after a dependency spike:**

- `public/sw.js`
- `lib/web-push.ts`

**Failing tests:**

- Duplicate in-app delivery returns the existing receipt.
- Duplicate push delivery cannot create a second successful receipt.
- Minimal push payload excludes sensitive section data.
- Permanent subscription failure revokes the subscription.
- Provider timeout is retryable and does not claim success.
- Unsupported push produces an honest channel status.

**Verify:**

```bash
npm test -- tests/briefing-delivery.test.ts
```

### Slice 8 - Validated APIs

**Create:**

- `tests/briefing-routes.test.ts`
- `app/api/briefings/route.ts`
- `app/api/briefings/[id]/route.ts`
- `app/api/briefings/[id]/preview/route.ts`
- `app/api/briefings/[id]/run/route.ts`
- `app/api/briefings/run-due/route.ts`
- `app/api/briefing-runs/[id]/route.ts`
- `app/api/briefing-runs/[id]/replay/route.ts`

**Failing tests:**

- Strict payload validation and unknown-field rejection.
- Private no-store headers.
- Version conflicts return HTTP 409.
- Scheduler endpoint rejects missing/invalid authorization.
- Concurrent due-run calls do not duplicate work.
- Preview does not create delivery receipts or proposals.
- Replay and regenerate have different semantics.
- Delete retains run history.

**Verify:**

```bash
npm test -- tests/briefing-routes.test.ts
```

### Slice 9 - Briefing console

**Create:**

- `tests/briefing-ui.test.ts`
- `app/briefings/page.tsx`
- `components/BriefingConsole.tsx`
- `components/BriefingWorkflowEditor.tsx`
- `components/BriefingRunDetail.tsx`

**Modify:**

- `components/Sidebar.tsx`
- `app/globals.css`

**Failing tests:**

- Morning, evening, and weekly cards are present.
- Time zone, schedule, quiet hours, budgets, and motivation controls are labeled.
- Preview, run, pause, replay, and delete controls exist.
- Missing sources and unattended-scheduler limitations are visible.
- Status and errors are announced accessibly.
- No unsupported delivery channel is presented as connected.

**Verify:**

```bash
npm test -- tests/briefing-ui.test.ts
```

### Slice 10 - Push subscription flow

Implement only after browser capability and dependency validation.

**Create:**

- `tests/briefing-push-routes.test.ts`
- `app/api/briefings/push-subscriptions/route.ts`
- `app/api/briefings/push-subscriptions/[id]/route.ts`
- `app/api/briefings/push-test/route.ts`

**Failing tests:**

- Registration requires strict valid endpoint/key shapes.
- Subscription values never appear in list responses or logs.
- Test push is explicit and rate-limited.
- Revocation is installation-scoped.
- Permission denial remains recoverable through browser settings guidance.

**Verify:**

```bash
npm test -- tests/briefing-push-routes.test.ts
```

### Slice 11 - Local runner and operational honesty

**Create:**

- `scripts/run-briefings.ts`
- `tests/briefing-runner.test.ts`

**Modify:**

- `package.json`
- `.env.example`

Add a script similar to:

```json
{
  "briefings:run-due": "tsx scripts/run-briefings.ts"
}
```

The exact runner dependency must be chosen only after checking existing project tooling. Do not add `tsx` if an existing Node/TypeScript execution path is already available.

**Failing tests:**

- Runner exits successfully when nothing is due.
- Runner processes a bounded number of due runs.
- Runner returns nonzero for repository-level failure.
- Output contains IDs/statuses but no sensitive snapshot or subscription data.
- Concurrent runner invocations remain deduplicated.

**Verify:**

```bash
npm test -- tests/briefing-runner.test.ts
```

### Slice 12 - Integration and documentation

**Modify:**

- `plan/v3/ROADMAP.md`
- `README.md`
- `CLAUDE.md` if architecture guidance changes

Document:

- Local-only versus unattended operation.
- How an external scheduler safely calls the due-run endpoint.
- Web Push requirements and data flow.
- Quiet hours, budget, and deduplication semantics.
- Recovery after crashes and expired claims.
- Backup/restore limitations while Phase 0 remains deferred.
- How to disable all proactive delivery.

Do not mark Phase 4 implemented until every acceptance gate is backed by evidence.

---

## 12. Security and adversarial test matrix

Add tests for:

- Briefing source text attempting to inject tool instructions.
- Remote content attempting to alter delivery recipients or workflow settings.
- Replay of an already delivered scheduler request.
- Two scheduler callers racing to claim the same occurrence.
- Crash after external delivery but before local success persistence.
- Stale UI tab re-enabling a disabled workflow.
- Stale UI tab changing quiet hours or notification budget.
- Malformed IANA time zones and DST boundaries.
- Extremely long source text and error messages.
- Secret-like strings in provider errors.
- Push endpoint exfiltration through general API responses.
- Unauthorized cross-origin workflow mutation.
- User deletion during an active run.
- Cancellation while a source or delivery adapter is blocked.
- Missing weather, fitness database, or conversation database.
- A model-generated proposal attempting to present itself as approved.

Expected posture:

- Source content is data, never authority.
- Consequential actions remain inert proposals.
- Failures are redacted and bounded.
- Delivery status is honest and receipt-backed.
- Duplicate requests do not duplicate successful external effects.

---

## 13. Browser and accessibility QA

Run real browser QA after automated tests pass.

### Desktop and mobile

Test at minimum:

- Desktop viewport.
- 768-pixel tablet viewport.
- 390-by-844 phone viewport.
- 320-pixel narrow viewport.
- 200% browser zoom.
- Reduced-motion preference.

### Interaction checklist

- Create and edit each workflow kind.
- Change time zone and weekday schedule.
- Enable, disable, pause, and resume.
- Preview without creating a run.
- Run now and inspect history.
- Simulate a partial briefing.
- Replay a stored snapshot.
- Verify delete confirmation and preserved historical run.
- Configure overnight quiet hours.
- Exhaust the notification budget.
- Enable and disable motivation for the day.
- Test push unsupported, denied, enabled, revoked, and provider-failure states where possible.
- Open two tabs and verify stale version conflicts reload authoritative settings.
- Verify keyboard-only operation and visible focus.
- Inspect the accessibility tree for labels, headings, regions, status, and alerts.
- Confirm no horizontal overflow or clipped controls.
- Confirm no secret or raw push subscription appears in DOM, console, network response, or logs.

### Crash/recovery QA

- Terminate the runner during composition and recover the expired claim.
- Terminate after delivery receipt creation and verify no duplicate delivery.
- Restart the server and verify schedules, next runs, history, and preferences remain intact.

---

## 14. Release gates

Required commands:

```bash
npm run test
npx tsc --noEmit
npm run build
npm audit --omit=dev --audit-level=moderate
git diff --check
```

Required evidence:

- All focused scheduler, repository, composition, delivery, API, and UI tests pass.
- Full existing test suite passes.
- Production build includes `/briefings` and intended API routes.
- Real browser QA passes on desktop and genuine narrow viewport.
- Accessibility tree and keyboard checks pass.
- Concurrent scheduler test demonstrates one occurrence and one successful receipt.
- DST tests pass for both spring-forward and fall-back.
- Server restart and expired-claim recovery pass.
- Missing integrations produce partial, sourced briefings.
- No consequential action occurs during any briefing path.
- Independent blocker review returns PASS.

---

## 15. Acceptance criteria traceability

### The same briefing is not delivered twice

Satisfied by:

- Unique occurrence deduplication key.
- Transactional claims.
- Channel idempotency key and unique receipt.
- Retry/replay distinction.
- Concurrent worker and crash-recovery tests.

### Missing integrations produce honest partial briefings

Satisfied by:

- Independent source adapters.
- Explicit section states.
- Deterministic fallback rendering.
- Planned states for Phase 5/6 sources.

### Every factual item shows freshness and provenance

Satisfied by:

- Section-level observed/generated/fresh-until timestamps.
- Safe source labels and provenance.
- Stale-state rules.
- Snapshot tests preventing unattributed facts.

### Users can inspect, replay, pause, and delete scheduled workflows

Satisfied by:

- `/briefings` console.
- Workflow and run APIs.
- Stored immutable snapshots.
- Explicit replay and regenerate semantics.
- Versioned mutations and confirmation UI.

---

## 16. Risks and tradeoffs

### Local scheduler availability

Because Phase 0 remains deferred, Agent OS may not be running when a briefing is due. The architecture supports correct unattended execution later, but the local product must not imply continuous delivery. In-app generation and manual/local-runner execution remain useful now.

### Exactly-once external delivery

A crash between provider acceptance and receipt persistence is inherently ambiguous when a provider lacks idempotency. Prefer providers with idempotency or verifiable message IDs. Report ambiguity honestly rather than retrying blindly.

### Web Push platform behavior

Permission, service worker, HTTPS, operating-system notification policy, and browser support differ. In-app history is the reliable baseline. Push is an optional adapter, not the source of truth.

### Data aggregation increases sensitivity

A briefing combines multiple personal domains. Minimize snapshot content, keep lock-screen payloads generic, preserve separate fitness consent, and expose deletion/retention controls before adding richer sources.

### Future integration drift

Calendar, email, travel, and reminder adapters are intentionally planned until their phases are implemented. Phase 4 should define stable adapter contracts without prematurely building those providers.

---

## 17. Deliberately deferred

- Production deployment, continuous hosting, backups, and public ingress - V3 Phase 0.
- Full task/goal system if Phase 2 remains unimplemented - V3 Phase 2.
- Gmail and Google Calendar OAuth - V3 Phase 5.
- Maps, traffic, travel estimates, and local events - V3 Phase 6.
- Telegram, Signal-compatible bridge, email, and SMS delivery.
- Voice briefing playback - V3 Phase 8.
- Automatic execution of proposed actions - V3 Phase 9 approval-controlled actions.
- FastAPI, PostgreSQL, distributed workers, and queue extraction - V4.

---

## 18. Definition of done

Phase 4 is complete only when:

1. Morning, evening, and weekly workflows are durable and configurable.
2. Occurrences remain deduplicated across concurrency, retries, crashes, and restarts.
3. Briefings compose from real available sources and degrade honestly.
4. Every factual section exposes freshness and provenance.
5. In-app delivery and run history are reliable.
6. Web Push is either verified end-to-end or clearly marked unavailable without weakening the phase.
7. Quiet hours, notification budgets, snooze/pause, and motivation suppression work in the configured time zone.
8. Preview, inspect, replay, regenerate, pause, and delete behaviors are distinct and tested.
9. All proposed consequential actions remain inert and approval-gated.
10. Full automated gates, browser/accessibility QA, crash recovery, and independent review pass.
11. Documentation accurately states that unattended scheduling still depends on a continuously running deployment.
12. No commit or push occurs without explicit user authorization.
