# Agent OS v4 roadmap — FastAPI headless backend

## Product vision

Agent OS v4 separates the life-assistant platform from its presentation layer.

V3 proves the daily J.A.R.V.I.S.-style experience: command center, tasks, goals, workouts, briefings, integrations, voice, and approval-controlled actions. V4 turns those capabilities into a durable, versioned, client-neutral backend so the same Agent OS can power:

- the existing Next.js web dashboard;
- an installable phone/tablet PWA;
- future native mobile applications;
- Raspberry Pi smart clocks and speakers;
- screenless voice devices;
- sensors and user-built hardware;
- trusted automation clients.

The V4 core is a Python FastAPI service with explicit HTTP and realtime contracts. The web GUI becomes one client of that service rather than the location where product behavior lives.

```text
Web dashboard / PWA / Android / Raspberry Pi / custom device
                            │
                            ▼
                 Versioned Agent OS API
                 HTTP + SSE + WebSocket
                            │
                            ▼
                    FastAPI backend
      ┌─────────────────────┼──────────────────────┐
      ▼                     ▼                      ▼
 Agent runtime        Life-domain services    Device gateway
      │                     │                      │
      ├── models            ├── tasks/goals       ├── pairing
      ├── tools/MCP         ├── workouts          ├── scopes
      ├── memory            ├── briefings         ├── telemetry
      └── approvals         └── notifications     └── realtime
                            │
                            ▼
                PostgreSQL + queue + object storage
```

## Relationship to V3

V4 is not a replacement for unfinished V3 product work.

- V3 defines what Agent OS does for the user.
- V4 changes where that behavior runs and how clients access it.
- V3 Phase 1 remains the next product milestone.
- V4 begins only after the V3 domain boundaries and first daily loop are proven well enough to extract.
- Features must not be redesigned merely because the implementation language changes.

V4 should be an incremental migration, not a big-bang rewrite.

## Why FastAPI

FastAPI is selected for the backend because it provides:

- typed request and response contracts through Python type hints and Pydantic;
- native async HTTP, SSE, and WebSocket support;
- a strong ecosystem for AI, speech, vision, data processing, and background workers;
- generated OpenAPI documentation and client generation;
- straightforward deployment as a persistent container;
- separation from React/Next.js rendering concerns;
- a natural runtime for future local-model, Whisper, and device workloads.

FastAPI does not automatically solve architecture, security, persistence, or background processing. V4 must preserve the trust boundaries already established in V2 and V3.

## Non-goals

V4 does not mean:

- rewriting every working component at once;
- turning Agent OS into dozens of microservices;
- moving authorization decisions into clients;
- exposing internal model/provider APIs directly to devices;
- allowing hardware devices to hold user-wide credentials;
- replacing PostgreSQL with in-memory state;
- using FastAPI background tasks as a durable job queue;
- making the public internet the default network boundary;
- removing the Next.js application or rebuilding the GUI in Python;
- changing product behavior without contract and migration tests.

## Target deployment architecture

The initial V4 production topology remains deliberately small:

```text
Reverse proxy / private network ingress
                │
       ┌────────┴────────┐
       ▼                 ▼
Next.js frontend     FastAPI API
(static/UI/BFF*)     canonical backend
                          │
              ┌───────────┼───────────┐
              ▼           ▼           ▼
          PostgreSQL    Redis*      Object storage*
              │           │           │
              ▼           ▼           ▼
          migrations   job queue    media/audio/images
                          │
                          ▼
                    worker process
```

`*` Redis and object storage are introduced only when a proven workload requires them. A private single-host deployment may initially use PostgreSQL plus a database-backed queue and local persistent media volume.

The Next.js frontend may temporarily act as a browser-facing backend-for-frontend (BFF) to preserve same-origin cookie behavior while the FastAPI service remains private. Direct browser-to-FastAPI access is permitted only after CORS, CSRF, cookie, proxy, and origin behavior are deliberately designed and tested.

## Core architectural rules

1. FastAPI is the canonical business and agent API.
2. Next.js owns presentation, routing, and optional same-origin proxying—not life-domain business rules.
3. Route handlers are thin; application services own use cases.
4. Repositories own persistence and transactions.
5. Integration adapters own external providers and MCP connections.
6. Domain models do not import FastAPI, React, provider SDKs, or database drivers.
7. Public schemas are versioned independently from database models.
8. Every consequential mutation supports idempotency and audit attribution.
9. Every request identifies the actor: user session, service, worker, or device.
10. Streaming terminal states remain typed, durable, and consistent across transports.
11. Cancellation and deadlines propagate through models, tools, MCP, workers, and subprocess trees.
12. Optional providers degrade honestly without taking down the core API.
13. One deployable backend remains the default until scale or isolation proves a service split is necessary.

## Proposed backend structure

```text
backend/
├── pyproject.toml
├── alembic.ini
├── Dockerfile
├── app/
│   ├── main.py
│   ├── config.py
│   ├── lifespan.py
│   ├── observability.py
│   ├── api/
│   │   ├── dependencies.py
│   │   ├── errors.py
│   │   ├── middleware.py
│   │   └── v1/
│   │       ├── router.py
│   │       ├── auth.py
│   │       ├── conversations.py
│   │       ├── agent.py
│   │       ├── tasks.py
│   │       ├── goals.py
│   │       ├── workouts.py
│   │       ├── briefings.py
│   │       ├── approvals.py
│   │       ├── integrations.py
│   │       └── devices.py
│   ├── domain/
│   │   ├── conversations/
│   │   ├── life/
│   │   ├── agent/
│   │   ├── actions/
│   │   └── devices/
│   ├── services/
│   ├── repositories/
│   ├── integrations/
│   ├── agent/
│   ├── workers/
│   └── security/
├── migrations/
└── tests/
    ├── unit/
    ├── contract/
    ├── integration/
    ├── security/
    └── e2e/
```

This is a target shape, not permission to create empty abstractions before they are needed.

## API conventions

### Versioning

- Public routes begin at `/api/v1` even though the product generation is V4.
- Product version and API version are separate concepts.
- Backward-compatible fields may be added within an API version.
- Breaking changes require a new API version or a documented compatibility period.
- Every client sends a client name and semantic version.

### Contracts

- Pydantic models reject unknown fields for security-sensitive requests.
- IDs use UUIDs with documented ownership and generation rules.
- Timestamps are RFC 3339 UTC; local time zones are explicit IANA identifiers.
- Lists use deterministic ordering and cursor pagination.
- Responses distinguish `complete`, `partial`, `error`, `aborted`, `timeout`, and `unavailable` states.
- Current data includes `observed_at`, `source`, and freshness where relevant.
- Errors use one typed envelope with stable machine codes and safe user messages.

### Idempotency

Consequential mutations accept:

```text
Idempotency-Key: <client-generated UUID>
```

The server records request identity, canonical payload hash, outcome, and external receipt. Reusing a key with a different payload is rejected. Retrying a completed request returns the recorded result rather than repeating the effect.

### Streaming

The existing typed agent event model is preserved conceptually:

```text
text
activity/tool-call
activity/tool-result
retry
source
image
result
fatal
done
```

- SSE remains the first transport for browser-compatible agent streaming.
- WebSocket is added only for bidirectional realtime voice/device sessions.
- A stream ending without a valid terminal event is an error.
- The durable message terminal state is authoritative after reconnect.
- Clients can resume or reconcile a run through stable run IDs.

## Authentication and authorization

V4 supports distinct actor types.

### Human browser sessions

- Login exchanges a long random access secret or future identity-provider assertion for an HttpOnly, Secure, SameSite cookie.
- Cookie-authenticated mutations require same-origin/CSRF validation.
- Browser clients never receive the root access secret.
- The BFF pattern is preferred initially to avoid cross-origin cookie complexity.

### Intentional API clients

- Scoped bearer credentials.
- Stored only in secure client storage.
- Revocable and independently rotatable.
- Rate-limited and audit-attributed.

### Devices

- Device-generated key pair and short-lived pairing code.
- User approval from a trusted session.
- Per-device identity and narrowly scoped credential.
- Scope and capability intersection: a device may only call operations both granted and physically supported.
- Lost-device revocation, key rotation, last-seen state, and software-version visibility.

### Workers and services

- Internal service identity separate from user and device credentials.
- Queue messages carry signed actor/action context, not unrestricted secrets.
- Workers re-check authorization and approval state before consequential effects.

### Authorization policy

Authorization answers:

```text
Who is acting?
On whose data?
From which device/service?
For which operation and resource?
Under which grant or approval?
With what risk class?
```

Resource ownership, device scopes, integration grants, and action approvals are enforced server-side at reusable service boundaries, not only in routes.

## Data strategy

### PostgreSQL

PostgreSQL is the preferred V4 authority because V4 anticipates:

- API and worker processes;
- multiple concurrent devices;
- durable jobs and approvals;
- richer relational life-domain data;
- deployment beyond one local process;
- transactional outbox and notification workflows.

### SQLite compatibility

The existing SQLite data remains supported during migration.

- Export from the current repository through a versioned canonical archive.
- Import into PostgreSQL transactionally.
- Preserve conversation, message, compaction, usage, and stable IDs.
- Verify counts, hashes, ordering, terminal states, and references before cutover.
- Retain the SQLite database as a read-only rollback artifact until acceptance is acknowledged.
- Never dual-write without reconciliation and failure semantics.

### Migrations

- Alembic owns PostgreSQL schema migrations.
- Migrations are forward-tested from every supported production schema.
- Destructive migrations use expand → backfill → verify → contract.
- Backup and restore are rehearsed before schema cutovers.
- Application startup checks schema compatibility and fails closed on unsafe mismatch.

### Sensitive fields

Field-level encryption is considered for precise locations, contact details, health records, and unusually sensitive integration-derived data. Encryption keys are not stored in the same database. Search indexes, queue payloads, traces, and exports must not recreate plaintext exposure.

## Agent runtime strategy

The migration must preserve provider neutrality.

- OpenRouter remains the primary cloud routing backbone unless deliberately changed.
- Direct providers and local OpenAI-compatible endpoints remain adapters.
- Model resolution is explicit and testable.
- Tools use typed Python interfaces with cancellation/deadline context.
- MCP supports remote Streamable HTTP and supervised local stdio where deployment permits it.
- Local stdio MCP servers run in constrained subprocesses with filtered environments.
- MCP output is untrusted and redacted before logging or model reuse.
- Skills and subagents retain progressive disclosure and bounded execution.
- Tool-side effects report receipts so retry logic cannot duplicate them.
- The Claude subscription CLI path remains a deployment-specific optional adapter and is unavailable on hosts without the authenticated CLI; it must not define the shared architecture.

The Python agent implementation is not assumed to be a line-for-line port of the Vercel AI SDK. Behavioral contract parity matters more than library parity.

## Background work

Scheduled briefings, notifications, integration synchronization, and long agent jobs require durable execution.

Initial options, selected during implementation based on proven needs:

1. PostgreSQL-backed job table and dedicated worker.
2. Redis plus a Python worker framework if throughput or scheduling warrants it.
3. A managed queue in AWS deployments behind the same worker interface.

Required semantics:

- durable enqueue before acknowledgement;
- explicit job states and terminal reasons;
- idempotency and deduplication;
- leases and heartbeat for running jobs;
- bounded retry with backoff;
- dead-letter/blocked state;
- actor and approval context;
- cancellation;
- inspectable logs with secret redaction;
- no in-process-only scheduler as the source of truth.

## Device and smart-clock support

V4 provides the backend foundation for custom hardware.

A Raspberry Pi clock should be a thin client that can:

- pair with Agent OS;
- report display, microphone, speaker, button, and sensor capabilities;
- fetch a compact clock/today view;
- receive reminders and briefing-ready events;
- capture push-to-talk audio;
- play synthesized responses;
- publish allowlisted sensor measurements;
- perform safe local functions such as brightness and volume;
- retain basic clock/alarm behavior during network outages.

The backend owns reasoning, personal data, tasks, integrations, approvals, and cross-device synchronization.

Example device scopes:

```text
today:read
weather:read
tasks:read
tasks:complete
workouts:write
voice:invoke
notifications:receive
sensors:publish
```

High-risk scopes such as email sending, spending, deletion, admin, and security-device control are never granted implicitly to a clock.

## Observability

V4 adds operational visibility without becoming an SRE product in the user experience.

Backend operators need:

- structured JSON logs with request/run/job/device correlation IDs;
- secret and PII redaction before log emission;
- request latency, stream duration, model/tool usage, queue depth, job failures, and integration health;
- distributed trace compatibility for API → worker → provider paths;
- health endpoints separating liveness, readiness, and capability status;
- audit events distinct from debugging logs;
- retention controls appropriate to personal data.

The user-facing Command Center shows concise capability health, not raw infrastructure telemetry.

## Migration method

V4 uses the strangler pattern.

```text
Existing Next.js route
        │
        ├── existing TypeScript service during migration
        │
        └── FastAPI equivalent after contract parity
```

For each vertical slice:

1. Freeze and document current behavior.
2. Add language-neutral contract fixtures.
3. Build the FastAPI endpoint and service with TDD.
4. Run both implementations against the fixtures.
5. Shadow read-only traffic where safe and compare results.
6. Move one client call to FastAPI behind a feature flag.
7. Monitor and test rollback.
8. Remove the TypeScript implementation only after acceptance.

Mutating endpoints are not shadow-executed against real providers. Compare validation and planning stages, then cut over with idempotency and a rollback plan.

---

## V4 phases

### Phase 0 — Architecture decision record and contract freeze

**Goal:** define the migration boundary before writing the Python backend.

Ships:

- ADR for FastAPI, PostgreSQL, frontend/BFF boundary, queue strategy, and deployment topology.
- Inventory of every Next.js API route, caller, authentication mode, durable store, integration, stream event, and side effect.
- Classification of routes as presentation-only, canonical API, internal operation, or obsolete.
- Language-neutral JSON fixtures for conversation, agent stream, task, goal, workout, briefing, approval, capability, and device contracts.
- Compatibility policy and rollback criteria.
- Baseline latency, test, and behavior evidence from the current system.

Acceptance gates:

- No public or device-facing contract depends on TypeScript-only types.
- Every consequential route has an owner, idempotency requirement, and approval class.
- The migration can be paused after any slice without leaving two ambiguous authorities.

### Phase 1 — FastAPI skeleton and production boundary

**Goal:** deploy an authenticated, observable FastAPI service with no product cutover yet.

Ships:

- Python project, locked dependencies, formatting, linting, type checking, and tests.
- FastAPI application factory and lifespan management.
- Typed configuration loaded from environment/secret providers.
- Request IDs, safe errors, logging redaction, liveness, readiness, and capability health.
- Browser, bearer, service, and future device authentication primitives.
- Same-origin/CSRF enforcement for cookie mutations.
- Reverse-proxy and private-network deployment configuration.
- OpenAPI generation and compatibility snapshot tests.
- Container image and local development workflow.

Acceptance gates:

- Missing production credentials fail closed.
- Invalid browser origin, bearer credential, and proxy headers are adversarially tested.
- OpenAPI contains no secret-bearing schemas.
- The empty service deploys, restarts, and reports honest readiness.

### Phase 2 — PostgreSQL foundation and conversation migration

**Goal:** establish durable storage and move the already-proven conversation domain first.

Ships:

- Async PostgreSQL repository boundary and transaction conventions.
- Alembic migration framework.
- Conversations, messages, compactions, imports/exports, search, and usage attribution.
- SQLite-to-PostgreSQL migration utility using canonical archives.
- Integrity verification and rollback procedure.
- No-store caching rules for sensitive endpoints.
- Contract parity tests against current TypeScript behavior.

Acceptance gates:

- Stable IDs, order, statuses, sources, images, compactions, and metadata survive migration.
- Import collision behavior rejects differing records transactionally.
- Search and context selection produce equivalent results for fixtures.
- A real backup, migration, verification, and rollback rehearsal passes.

### Phase 3 — Canonical agent streaming runtime

**Goal:** move provider-neutral agent execution behind FastAPI without regressing terminal integrity.

Ships:

- Provider interfaces and explicit model resolution.
- Typed SSE event encoding and reconnect/reconciliation behavior.
- Durable user and assistant records for preflight, stream, cancellation, timeout, partial output, and provider failures.
- Deadline and cancellation context propagated through nested model/tool calls.
- Safe pre-effect retry and no retry after possible consequential effects.
- Usage and cost attribution with measured/estimated provenance.
- Feature-flagged Next.js client cutover.

Acceptance gates:

- Contract fixtures match the current runtime semantics.
- Browser disconnect, cancellation, timeout, malformed provider output, and process death leave honest durable states.
- No duplicate tool effect occurs during retry or reconnect.
- The web UI can switch back to the old route during the compatibility window.

### Phase 4 — Tools, memory, grounding, and MCP

**Goal:** restore the shared capability plane in Python.

Ships:

- Memory search/read/write tools with provenance and review boundaries.
- Web search, URL retrieval, feeds, weather, and media adapters.
- Skills and bounded subagent interfaces.
- MCP remote HTTP client and supervised stdio adapter.
- Per-integration cancellation, timeout, scope, status, and redaction.
- Tool registry/capability API consumed by the dashboard and devices.
- Compatibility tests for representative tool calls and failures.

Acceptance gates:

- Tool and MCP output cannot alter policy or authorization.
- Secrets and target details are absent from browser/device capability responses.
- Unavailable MCP servers degrade independently.
- Cancellation reaches tools, nested calls, MCP sessions, and subprocess trees.

### Phase 5 — V3 life domains

**Goal:** move tasks, goals, XP, workouts, and briefings into canonical backend services.

Ships:

- Task, goal, progression, workout, and briefing APIs.
- Transactional XP and event history.
- Recurrence and time-zone handling.
- Scheduler/job-run persistence and worker execution.
- Notification outbox.
- Existing V3 GUI switched to generated or shared API clients.

Acceptance gates:

- Web and test clients produce identical domain outcomes.
- Retried task/workout requests cannot double-award XP.
- Scheduled briefings are delivered at most once per occurrence.
- Time-zone and daylight-saving fixtures pass.

### Phase 6 — Approval and external-action service

**Goal:** centralize authorization for email, messaging, browser, spending, deletion, and physical actions.

Ships:

- Action proposal, policy evaluation, approval, execution, and receipt APIs.
- Risk taxonomy enforcement.
- Exact-content binding between approval and execution.
- Expiring approvals, revocation, and device eligibility rules.
- Transactional outbox/external receipt reconciliation.
- Immutable user-visible action history and rollback guidance.

Acceptance gates:

- Approval substitution, replay, race, confused-deputy, and stale-content attacks fail.
- An approval for one recipient/body/amount cannot authorize another.
- External uncertainty is recorded as unknown/partial, never fabricated success.
- High-risk operations cannot be approved from an ineligible low-trust device.

### Phase 7 — Device API and smart-clock simulator

**Goal:** prove Agent OS as a headless platform before building physical hardware.

Ships:

- Device registration, pairing, key rotation, scopes, revocation, last-seen, and capability reporting.
- Device-oriented today, weather, task, workout, notification, and voice-session APIs.
- Compact payloads with caching and offline freshness metadata.
- Browser-based smart-clock simulator implementing a realistic small-screen capability set.
- Realtime event channel for reminders, briefing availability, run progress, and approval handoff.
- Device rate limits and per-device audit attribution.

Acceptance gates:

- Pairing requires approval from a trusted human session.
- Revocation stops new access immediately and invalidates realtime sessions.
- A retried hardware mutation is idempotent.
- The simulator remains functional under slow, intermittent, and offline network conditions.

### Phase 8 — Raspberry Pi reference client

**Goal:** deliver one supported custom-device implementation.

Ships:

- Small Python or lightweight native client separate from the FastAPI backend.
- Secure first-boot pairing.
- Clock/weather/today/workout display modes.
- Physical push-to-talk, confirm, cancel, volume, and brightness controls.
- Audio capture and playback with visible recording state.
- Local timer, alarm, and cached-view operation during backend outages.
- Optional allowlisted temperature/light sensor publishing.
- Signed update or documented secure-update process.
- Device diagnostics that reveal no user secrets.

Acceptance gates:

- The device holds only its scoped credential, never provider or root credentials.
- Power loss and network interruption do not corrupt local or backend state.
- Raw audio follows configured deletion policy.
- The Pi cannot escalate its own scopes or approve prohibited actions.

### Phase 9 — Frontend separation and legacy TypeScript backend retirement

**Goal:** finish the migration with FastAPI as the sole product backend.

Ships:

- Next.js contains presentation, client state, and optional BFF/session proxy only.
- All business behavior and integrations are removed from route handlers and frontend modules.
- TypeScript API routes are deleted or reduced to documented proxy endpoints.
- Generated typed client from the OpenAPI contract where it improves reliability.
- End-to-end browser and device suites against FastAPI.
- Updated local, server, AWS, backup, recovery, and contributor documentation.
- Removal plan for compatibility flags and obsolete dependencies.

Acceptance gates:

- Repository search confirms no duplicate business authority remains in Next.js.
- All production clients use the versioned API.
- Rollback artifacts and data backups are retained for the declared window.
- Final security review, migration audit, load test, browser QA, and hardware QA pass.

---

## Testing strategy

### Python backend checks

Expected baseline commands will be finalized with the Python toolchain, likely including:

```text
pytest
ruff check
ruff format --check
mypy or pyright
alembic migration checks
pip-audit or equivalent dependency audit
```

### Existing frontend checks

```text
npm test
npx tsc --noEmit
npm run build
npm audit --omit=dev --audit-level=moderate
git diff --check
```

### Contract testing

- OpenAPI snapshot and breaking-change detection.
- Shared JSON fixtures consumed by Python and TypeScript tests.
- SSE golden streams for completion, error, cancellation, timeout, retry, tools, and partial output.
- Authentication and authorization matrix for browser, bearer, service, and device actors.
- Database migration and archive round trips.

### End-to-end testing

- Browser login, dashboard, chat streaming, tasks, workouts, approvals, and refresh persistence.
- API client tests independent of the web UI.
- Smart-clock simulator under normal, slow, disconnected, and revoked-device conditions.
- Worker restart during scheduled and consequential workflows.
- Backup/restore and SQLite/PostgreSQL migration rehearsal.

### Security testing

- CSRF, CORS, origin, proxy-header, and redirect attacks.
- Broken object-level authorization and cross-user/device access.
- Token leakage through errors, logs, OpenAPI, traces, queue payloads, and status APIs.
- MCP/tool prompt injection and malicious external content.
- Idempotency replay and payload substitution.
- Approval binding, expiration, race, and confused-deputy attacks.
- Subprocess argument and environment injection.
- Rate limits and resource exhaustion for streaming, voice, and device endpoints.

## Performance targets

Initial targets are measured and refined rather than treated as guarantees:

- Health and cached device-view API responses should normally complete in under 250 ms on the private network.
- Agent stream setup should begin promptly without waiting for the full model result.
- The API should sustain expected concurrent web/device connections on one modest persistent host.
- Background jobs must not starve interactive agent requests.
- Device payloads should be compact and cacheable.
- Slow providers must be isolated by deadlines and concurrency limits.

Load testing should model personal multi-device use, not artificial hyperscale.

## Operational and release rules

Every migration phase requires:

- RED → GREEN → REFACTOR development.
- Frozen contract fixtures before implementation.
- Database migration and rollback evidence.
- Secret-safe logs and diagnostics.
- Cancellation, timeout, restart, and partial-failure tests.
- Real browser QA and accessibility checks.
- API-only client verification.
- Independent blocker-only review against the final frozen tree.
- Updated deployment and recovery documentation.
- No commit, release, or cutover based solely on happy-path behavior.

## Decision points to resolve before V4 begins

1. Whether the first V4 deployment is a private server or AWS.
2. Whether Next.js remains a browser BFF or the browser calls FastAPI directly.
3. PostgreSQL from day one versus a brief compatibility period with SQLite.
4. Database-backed jobs versus Redis/managed queue.
5. Python agent framework versus a deliberately small in-house loop around provider SDKs.
6. How current vault files are mounted and confined in container deployments.
7. Whether the Claude subscription CLI remains supported only for local deployments.
8. Object-storage requirements for audio, images, and exports.
9. The first reference Raspberry Pi display and audio hardware.
10. API compatibility and deprecation duration for independently deployed devices.

These decisions should be documented as ADRs using measured V3 requirements, not chosen speculatively now.

## Success criteria

V4 succeeds when:

- Agent OS behavior is available through a stable documented API without the web GUI.
- The existing dashboard is a client of the same API used by custom devices.
- A Raspberry Pi smart-clock simulator—and then physical reference device—can securely pair and use daily capabilities.
- FastAPI is the sole authority for business rules, agent execution, persistence, policy, and integrations.
- Conversations and V3 life data migrate without silent loss.
- Scheduled and consequential work is durable, idempotent, inspectable, and approval-controlled.
- Devices receive only the data and permissions appropriate to their capabilities.
- The system remains deployable as one understandable private stack.
- Security, privacy, and recovery improve rather than regress during the language migration.
