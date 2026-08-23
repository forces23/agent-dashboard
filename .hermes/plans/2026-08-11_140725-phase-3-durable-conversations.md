# Phase 3 Durable Conversations Implementation Plan

> **For Hermes:** Implement task-by-task with TDD and independent review. Do not commit or push unless the user explicitly asks.

**Goal:** Replace browser-only chat persistence with dependable server-side SQLite conversations, lossless localStorage migration, versioned export/import, visible context compaction, session search, and per-session usage.

**Architecture:** SQLite becomes the source of truth for sessions and messages. The browser keeps only a UI cache and a one-time migration marker; completed, failed, and interrupted assistant output is persisted by the server-side stream routes so closing the tab cannot erase it. Both the canonical `/api/agent` runtime and the separate `/api/claude` subscription transport use the same conversation repository and message model.

**Tech stack:** Next.js 15 route handlers, TypeScript, `node:sqlite` on Node >=22.13, Zod, SQLite WAL/FTS5, Vitest, existing typed SSE protocol.

---

## Current context and boundaries

- `components/SessionsProvider.tsx:5-76` currently treats `agentos.sessions.v1` localStorage as the source of truth.
- `components/SessionView.tsx:23-32` currently owns the persisted `Session` shape; persistence types should move to a server-safe shared module.
- `/api/agent` receives the entire browser transcript. The server does not currently own message history.
- `/api/claude` persists only the Claude CLI resume UUID in browser state.
- `lib/costlog.ts` records global usage without a session identifier.
- V2 Phase 3 is defined in `plan/v2/ROADMAP.md:63-71`. The older `plan/PHASE_3.md` is a historical, reverted voice experiment and is not this phase.
- Preserve all Phase 1 trust boundaries and Phase 2 cancellation, timeout, retry, terminal-state, and Claude process-group guarantees.
- Keep the app local-first. No account system, cloud sync, embeddings, collaborative editing, or background sync in this phase.
- Never delete the original localStorage payload automatically. Import must be repeatable and rollback-safe.

## Proposed data model

### `sessions`

- `id TEXT PRIMARY KEY` — validated UUID.
- `title TEXT NOT NULL`.
- `target_json TEXT NOT NULL` — parsed and validated through a shared Target schema.
- `folder TEXT NULL` — validated again through the filesystem allowlist before runtime use.
- `permission_mode TEXT NULL`.
- `claude_session_id TEXT NULL` — validated Claude resume UUID.
- `compact_context TEXT NULL`.
- `context_budget_tokens INTEGER NOT NULL DEFAULT 64000`.
- `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`.

### `messages`

- `id TEXT PRIMARY KEY` — client-generated UUID for idempotency.
- `session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE`.
- `ordinal INTEGER NOT NULL` with `UNIQUE(session_id, ordinal)`.
- `role TEXT NOT NULL CHECK(role IN ('user','assistant','system','summary'))`.
- `content TEXT NOT NULL`.
- `status TEXT NULL CHECK(status IN ('error','aborted','compacted'))`.
- `sources_json TEXT NULL`, `images_json TEXT NULL`.
- `model TEXT NULL`, `category TEXT NULL`.
- `created_at TEXT NOT NULL`.

### `compactions`

- `id TEXT PRIMARY KEY`, `session_id TEXT NOT NULL`.
- `summary_message_id TEXT NOT NULL`.
- `first_ordinal INTEGER NOT NULL`, `last_ordinal INTEGER NOT NULL`.
- `source_token_estimate INTEGER NOT NULL`, `summary_token_estimate INTEGER NOT NULL`.
- `model TEXT NOT NULL`, `created_at TEXT NOT NULL`.
- Original messages remain stored and exportable; compaction changes context selection, not history.

### Usage attribution

Extend `UsageEntry` with optional `sessionId` and `runId`. Preserve the JSONL global metrics source initially, but expose filtered session totals. Do not duplicate global cost accounting into a second mutable ledger during this phase.

## API surface

- `GET /api/sessions?cursor=&limit=&query=` — paginated session list or FTS search.
- `POST /api/sessions` — create one session.
- `GET /api/sessions/[id]` — session plus ordered messages and context metadata.
- `PATCH /api/sessions/[id]` — title, target, folder, permission mode, budget.
- `DELETE /api/sessions/[id]` — abort active run first, then transactional delete.
- `POST /api/sessions/[id]/messages` — idempotent user/local-system message insertion.
- `GET /api/sessions/[id]/export` — versioned single-session JSON download.
- `POST /api/sessions/import` — validated, transactional, idempotent bundle import.
- `GET /api/sessions/[id]/usage` — token/cost totals and model/category breakdown.

Mutation routes must use the existing same-origin protections and new strict Zod schemas. Dynamic IDs must be UUID-validated before database access.

---

## Task 1: Prove and establish the SQLite boundary

**Objective:** Verify `node:sqlite` works under Next development, production build, and the project’s Node runtime before building on it.

**Files:**
- Create: `lib/conversations-db.ts`
- Create: `tests/conversations-db.test.ts`
- Modify: `package.json` to declare the minimum supported Node version if the spike passes.

**TDD steps:**
1. Add a failing test that opens a temporary database, enables foreign keys/WAL, creates a table, writes, reads, and closes it.
2. Add a server-only database factory with an injected path for tests and default `data/agent-os.sqlite` in the app.
3. Ensure one process-level connection, `busy_timeout`, `foreign_keys=ON`, and WAL mode.
4. Add a tiny server-only import/build test so the module can never enter a client bundle.
5. Run the focused test, TypeScript, and production build.

**Fallback:** If `node:sqlite` fails Next bundling or the supported deployment Node version, stop and replace only the adapter with `better-sqlite3`; do not change repository interfaces.

## Task 2: Add migrations and the typed conversation repository

**Objective:** Create the schema through versioned, transactional migrations and expose repository methods rather than SQL in routes/components.

**Files:**
- Create: `lib/conversations-schema.ts`
- Create: `lib/conversations.ts`
- Create: `tests/conversations.test.ts`
- Modify: `.gitignore` only if `data/*.sqlite*` is not already ignored.

**TDD coverage:**
- Fresh migration creates all tables, indexes, and FTS structures.
- Reopening is idempotent.
- Unknown future `user_version` fails closed.
- Session/message CRUD preserves ordering and metadata.
- Duplicate message UUID is idempotent, not duplicated.
- Deleting a session cascades messages and compactions.
- Invalid enum/JSON data is rejected at the repository boundary.
- Concurrent writes respect `busy_timeout` and transactions.

**Migration policy:** Back up an existing database before any destructive future migration. Phase 3’s initial migration is additive only.

## Task 3: Move persistence types and define strict API contracts

**Objective:** Share server-safe session/message schemas without importing client components into route code.

**Files:**
- Create: `lib/conversation-contracts.ts`
- Modify: `components/SessionView.tsx`
- Modify: `components/SessionsProvider.tsx`
- Modify: `lib/api-contracts.ts`
- Test: `tests/conversation-contracts.test.ts`

**TDD coverage:**
- Target discriminated union accepts Auto, subscription, OpenRouter, and local forms only.
- Import bundle is versioned and size/count bounded.
- Paths, Claude UUIDs, message status, URLs, images, and token budgets are constrained.
- Unknown fields are rejected.
- API response types preserve all current `Session`, `Msg`, and Claude metadata.

## Task 4: Build authenticated session CRUD routes

**Objective:** Expose the repository through small route handlers with no exported shared helpers.

**Files:**
- Create: `app/api/sessions/route.ts`
- Create: `app/api/sessions/[id]/route.ts`
- Create: `app/api/sessions/[id]/messages/route.ts`
- Create: `tests/session-routes.test.ts`

**TDD coverage:**
- Create/list/read/update/delete happy paths.
- Malformed JSON, unknown fields, invalid UUIDs, oversized payloads, traversal paths, and invalid targets fail with structured 4xx responses.
- Cookie-authenticated cross-origin mutations remain rejected by middleware.
- Message insertion is idempotent.
- Delete aborts an active browser run before the UI issues the API mutation.

## Task 5: Implement lossless localStorage migration

**Objective:** Import `agentos.sessions.v1` exactly once without deleting or corrupting the original data.

**Files:**
- Create: `lib/session-import.ts`
- Create: `app/api/sessions/import/route.ts`
- Create: `tests/session-import.test.ts`
- Modify: `components/SessionsProvider.tsx`

**Flow:**
1. Load sessions from SQLite.
2. If localStorage contains sessions and the browser lacks a successful migration receipt, validate the local bundle locally.
3. POST a versioned import with an idempotency key derived from the stable bundle content.
4. Import all sessions/messages in one database transaction.
5. Preserve IDs and order where valid; map invalid legacy IDs deterministically and return the mapping.
6. Set `agentos.sessions.v1.migrated` only after the server confirms the committed counts.
7. Keep `agentos.sessions.v1` untouched for rollback/export.
8. Surface migration errors with Retry and Download Backup controls; never silently start with an empty list.

**TDD coverage:** empty, malformed, duplicate, partial, repeated, and interrupted imports; ID mapping; exact count/content verification; transaction rollback on any invalid record.

## Task 6: Make server sessions the UI source of truth

**Objective:** Replace localStorage writes with server-backed session state while preserving responsive optimistic UI and in-flight run controllers.

**Files:**
- Modify: `components/SessionsProvider.tsx`
- Modify: `components/Sidebar.tsx`
- Modify: `components/SessionView.tsx`
- Modify: `components/ClaudeChat.tsx`
- Create: `components/SessionTransfer.tsx`
- Test: `tests/session-provider-contract.test.ts`

**Behavior:**
- Initial load comes from `/api/sessions`.
- New, rename, target, workspace, permissions, and delete mutations persist immediately.
- User messages get UUIDs and are inserted before runtime execution.
- Optimistic updates roll back or show a durable sync error on failure.
- Navigation during a run still works.
- Reload restores the same active session via URL/query or a small non-authoritative UI preference; conversation data never depends on localStorage.

## Task 7: Persist runtime terminal output server-side

**Objective:** Ensure completed, failed, aborted, and partially streamed assistant messages survive refresh or tab closure.

**Files:**
- Modify: `app/api/agent/route.ts`
- Modify: `app/api/claude/route.ts`
- Modify: `lib/agent.ts`
- Modify: `lib/api-contracts.ts`
- Modify: `components/SessionView.tsx`
- Modify: `components/ClaudeChat.tsx`
- Create: `tests/conversation-stream-persistence.test.ts`

**Design:**
- Runtime requests carry `conversationId`, `userMessageId`, and a preallocated `assistantMessageId`.
- The route loads validated context from SQLite rather than trusting a browser-supplied transcript.
- A server-side stream observer accumulates canonical text/tool metadata and transactionally saves the assistant terminal state exactly once.
- Browser disconnect/cancel saves partial text with `aborted`; provider/tool failure saves partial text with `error`.
- Retry remains inside one run and one assistant message; it cannot duplicate user or assistant rows.
- Claude’s CLI resume UUID remains separate from the Agent OS conversation UUID.

**Critical regression tests:** refresh during stream, Stop, delete during stream, provider timeout, malformed provider event, pre-output escalation, consequential tool call, duplicate request replay, and server persistence when the browser never executes its final state update.

## Task 8: Add versioned export/import

**Objective:** Keep conversations portable and recoverable without exposing server paths or credentials.

**Files:**
- Create: `app/api/sessions/[id]/export/route.ts`
- Extend: `app/api/sessions/import/route.ts`
- Modify: `components/SessionTransfer.tsx`
- Test: `tests/session-transfer.test.ts`

**Format:** `{ version, exportedAt, sessions, messages, compactions }`. Exclude active controllers, raw secrets, MCP environment, filesystem internals, and usage rows unless explicitly selected.

**Acceptance:** export → delete → import reproduces content and metadata; repeated import is idempotent; malformed/oversized files fail before writes; imported workspace paths are stored but must pass the current allowlist again before use.

## Task 9: Implement visible context planning and compaction

**Objective:** Bound generic-model context without hiding what was summarized or destroying full history.

**Files:**
- Create: `lib/context-planner.ts`
- Create: `lib/compaction.ts`
- Create: `app/api/sessions/[id]/compact/route.ts`
- Modify: `app/api/agent/route.ts`
- Modify: `components/SessionView.tsx`
- Modify: `components/ClaudeChat.tsx`
- Test: `tests/context-planner.test.ts`
- Test: `tests/compaction.test.ts`

**Policy:**
- Use a deterministic conservative token estimate first; do not add a tokenizer dependency until measured error requires it.
- Show estimated used/budget tokens in the session header.
- Reserve explicit headroom for system/profile/tool schemas and the next answer.
- Keep recent turns verbatim; replace only older context with a persisted `summary` message.
- Show a visible transcript boundary: what range was summarized, when, by which model, and estimated before/after tokens.
- Preserve all original messages for history/export/search.
- Never compact during a consequential active tool step.
- Automatic compaction may prepare a summary, but replacing context must be explicit/visible and recoverable.

## Task 10: Add FTS5 session search

**Objective:** Search titles and message text with fast, cited navigation to the matching session/message.

**Files:**
- Extend: `lib/conversations-schema.ts`
- Extend: `lib/conversations.ts`
- Extend: `app/api/sessions/route.ts`
- Modify: `components/Sidebar.tsx`
- Test: `tests/session-search.test.ts`

**TDD coverage:** title/content matches, Unicode, punctuation, empty query, snippets, deterministic ranking/tiebreaking, deleted sessions, imported sessions, and FTS synchronization after message updates/deletes. Search results must return a session ID and matching message ID/ordinal.

## Task 11: Add per-session usage and cost

**Objective:** Attribute model tokens/cost to the conversation without breaking global metrics.

**Files:**
- Modify: `lib/costlog.ts`
- Modify: `lib/agent.ts`
- Modify: `lib/image.ts`
- Create: `app/api/sessions/[id]/usage/route.ts`
- Modify: `components/SessionView.tsx`
- Test: `tests/session-usage.test.ts`

**TDD coverage:** session filtering, global totals unchanged, estimated OpenRouter cost, direct image cost, retry attribution, aborted runs, search/tool rows where attributable, legacy rows without session IDs, and no double counting.

## Task 12: Documentation, migration rehearsal, and release gate

**Objective:** Prove Phase 3 under failure, migration, production, and browser conditions.

**Files:**
- Create during implementation: `plan/v2/PHASE_3.md`
- Modify: `plan/v2/ROADMAP.md`
- Modify: `README.md`
- Modify: `CLAUDE.md`
- Modify: `.env.example` only for optional database/context settings.

**Automated gate:**
- `npm test`
- `npx tsc --noEmit`
- `npm run build`
- `npm audit --omit=dev --audit-level=moderate`
- `git diff --check`

**Migration rehearsal:**
- Use a copied representative `agentos.sessions.v1` fixture, never the user’s only browser copy.
- Import, compare exact session/message counts and stable content hashes, restart the server, and compare again.
- Simulate a rejected row and verify full transaction rollback.
- Repeat the same import and verify zero duplicates.
- Export, delete, import, and verify round-trip equivalence.
- Back up and restore the SQLite file.

**Browser QA in Brave, with Safari fallback:**
- Existing local sessions migrate visibly and remain after reload/server restart.
- Create, rename, retarget, delete, search, export, and import.
- Start a long run, navigate away/back, Stop, refresh, and verify durable partial state.
- Delete an active run and verify cancellation.
- Trigger context compaction and inspect the visible summary boundary/token budget.
- Verify keyboard/focus behavior and narrow viewport layouts.
- Confirm no unlabeled controls, duplicate IDs, console errors, or hidden failure states.

**Independent review:** require a blocker-only review of migration safety, SQL/FTS correctness, route validation, cancellation/persistence races, idempotency, filesystem boundary preservation, and export redaction before marking Phase 3 complete.

---

## Acceptance criteria

Phase 3 is complete only when:

1. Browser localStorage is no longer the authoritative conversation store.
2. Sessions and every terminal message state survive browser and server restarts.
3. Existing `agentos.sessions.v1` data imports transactionally, idempotently, and without deleting the source.
4. Export/import round-trips all conversation content and safe metadata.
5. Generic and Claude transports share the same durable conversation repository without conflating their IDs.
6. Context use and compaction are visible, bounded, reversible, and preserve original history.
7. Session search returns useful message-level matches.
8. Session usage/cost is attributable without changing global totals.
9. Phase 1 security and Phase 2 cancellation/retry guarantees remain covered by regression tests.
10. Full automated gates, migration rehearsal, real browser QA, and independent review pass.

## Risks and decisions

- **SQLite runtime support:** prove `node:sqlite` in both dev and production before committing to it. Current local Node is v26 and exposes `node:sqlite`; deployment must meet the documented minimum.
- **Write races:** idempotent message UUIDs, transactions, WAL, and one repository prevent duplicate terminal writes.
- **Browser/server divergence:** the server wins; optimistic UI must reconcile and visibly report sync failures.
- **Compaction trust:** summaries can omit facts. Preserve originals, show provenance/ranges, and allow regeneration.
- **Usage accuracy:** AI-SDK costs remain estimated from cached pricing; label estimates honestly.
- **Import safety:** bounded strict schemas, all-or-nothing transactions, receipts, and preserving the source localStorage prevent loss.
- **Scope control:** do not add embeddings, cloud sync, multi-user identity, or voice in this phase.

## Recommended implementation order

1. SQLite spike and repository.
2. Contracts and CRUD routes.
3. Lossless localStorage migration.
4. Server-backed provider/UI.
5. Server-side stream persistence.
6. Export/import.
7. Context planning/compaction.
8. FTS search.
9. Usage attribution.
10. Documentation, failure rehearsal, browser QA, and independent review.
