# Agent OS v2 roadmap

## Product thesis

Agent OS is a **personal AI control plane**: one continuing relationship and memory regardless of which model handles a task.

The product is not the model picker, benchmark, graph, or gallery. Those support one dependable loop:

1. Ask one assistant.
2. Recall the right personal context.
3. Choose an appropriate model.
4. Retrieve current evidence when needed.
5. Show tool use and consequential actions.
6. Save durable outcomes with provenance.
7. Ask before risky or irreversible actions.
8. Make cost and history inspectable.

V2 prioritizes trust and daily dependability before adding more futuristic surfaces.

## Rules for v2

- `/api/agent` remains the canonical OpenRouter-first runtime.
- Keep one Node/Next.js application until a workload proves it needs a worker or ML sidecar.
- A phase ships one independently useful capability with automated acceptance checks.
- Security and approval boundaries precede more action-taking tools.
- UI status must describe the running system, not planned architecture.
- Prefer measured daily-use problems over speculative features.

## Phases

### Phase 1 — Trust boundary ✅

**Goal:** make local and tunneled deployment safe enough to continue building on.

Ships:

- A production access-token login with an HttpOnly, SameSite session cookie.
- Bearer-token support for intentional API automation.
- Same-origin checks for cookie-authenticated state-changing API requests.
- Loopback-only `dev` and `start` commands by default.
- MCP API responses that never return configured environment secrets.
- Strict MCP input validation and safe server names.
- Approved filesystem roots for folder browsing, project capability discovery, and Claude working directories.
- No remotely selectable Claude `bypassPermissions` mode.
- A real automated test command covering the trust boundary.
- Updated environment/deployment documentation.

Detailed acceptance criteria: [PHASE_1.md](./PHASE_1.md).

### Phase 2 — One canonical agent runtime ✅

**Goal:** remove competing truths about chat execution.

- Move retry/escalation behavior into `/api/agent`.
- Define and share one typed SSE event contract.
- Add request cancellation and provider timeouts.
- Validate every public route payload.
- Mark `/api/chat` legacy, migrate remaining callers, then remove it.
- Resolve or remove the unused `agent-driver` routing concept.

Detailed acceptance criteria: [PHASE_2.md](./PHASE_2.md).

### Phase 3 — Durable conversations ✅

**Goal:** make sessions dependable rather than browser-local prototypes.

- Store sessions and messages server-side in SQLite.
- Preserve local-first export/import.
- Add generic context compaction with visible summaries and token budgets.
- Add session search and per-session usage/cost.
- Migrate existing `localStorage` sessions without data loss.

Detailed acceptance criteria and operations: [PHASE_3.md](./PHASE_3.md).

### Phase 4 — Honest, capability-aware shell

**Goal:** make the first screen explain and operate the real product.

- Capability-aware chat empty state and example tasks.
- Live status for vault, search, providers, MCP, and spend.
- Drive the brain/system map from real status data.
- Label unavailable and planned capabilities explicitly.
- Rewrite top-level documentation around the running product.

### Phase 5 — Evaluated memory loop

**Goal:** know that the assistant recalls and saves the right things.

- Build a small personal recall benchmark.
- Measure keyword/link recall before introducing embeddings.
- Add review/accept/reject flows for memory inbox notes.
- Preserve source and retrieval-date provenance.
- Surface why a note was retrieved and used.

### Phase 6 — The daily Jarvis loop

**Goal:** ship one proactive workflow worth using every day.

- Daily and weekly review over sessions, vault notes, goals, and commitments.
- Explicit proposed actions rather than silent changes.
- Notification/scheduler worker with an inspectable run log.
- User approval before writes outside the memory inbox.

### Phase 7 — Voice and realtime conversation

**Goal:** add voice after the text loop is trustworthy.

- Provider-neutral STT and TTS seams.
- Chained OpenRouter conversation through the canonical agent runtime.
- Barge-in, end-of-utterance detection, failure recovery, and visible cost.
- Optional local ML sidecar only if privacy or latency justifies it.

### Phase 8 — Hands

**Goal:** allow consequential computer action behind explicit policy.

- Central action taxonomy: read, spend, write, execute, destructive.
- Suggest-only mode, then approve-once and scoped approvals.
- Immutable action log and clear rollback guidance.
- Computer control only after approval enforcement has adversarial tests.

## Continuous quality track

Every phase maintains:

- `npm test`
- `npx tsc --noEmit`
- `npm run build`
- dependency audit review
- current README and deployment notes

No phase is complete when its only evidence is that the happy path worked manually.
