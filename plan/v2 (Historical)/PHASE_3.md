# Phase 3 — Durable conversations

This is the authoritative V2 Phase 3. The older `plan/PHASE_3.md` describes a reverted pre-V2 voice experiment and is not this phase.

## Goal

Make conversations durable, searchable, transferable, and inspectable without weakening the Phase 1 trust boundary or the Phase 2 runtime contract.

## Shipped architecture

```text
SessionView / ClaudeChat
        │ optimistic cache
        ▼
 authenticated /api/sessions routes
        ▼
 lib/conversations.ts
        ▼
 private versioned SQLite + FTS5
```

`/api/agent` and `/api/claude` keep their genuine transport differences, but both accept Agent OS conversation/message UUIDs. The server writes the user turn before execution and writes the assistant terminal state before sending the final `done` event. Idempotent message UUIDs prevent the optimistic browser write from duplicating the server write.

## Storage and migration

- Default database: `data/agent-os.sqlite`; override with `AGENT_OS_DB_PATH`.
- Runtime: Node 22.13+ built-in `node:sqlite`.
- Startup enables foreign keys, WAL, and a five-second busy timeout.
- `schema_migrations` records applied versions.
- Sessions own ordered messages and compaction metadata; deletes cascade.
- FTS5 indexes titles and transcript content.
- Database and export files are private user data and must never be placed under `public/` or committed.

On first load, `SessionsProvider` reads `agentos.sessions.v1` as untrusted legacy input, creates deterministic message UUIDs, validates the versioned import on the server, and writes an acknowledgement marker only after success. The original localStorage value is retained. Retrying an interrupted import is idempotent by session and message UUID.

## APIs

- `GET/POST /api/sessions`
- `GET/PATCH/DELETE /api/sessions/:id`
- `POST/DELETE /api/sessions/:id/messages`
- `GET /api/sessions?query=…`
- `GET /api/sessions/:id/export`
- `POST /api/sessions/import`
- `POST /api/sessions/:id/compact`
- `GET /api/sessions/:id/usage`

All mutation routes remain behind middleware authentication and same-origin enforcement. Payloads use strict Zod schemas, bounded counts and content sizes, UUID validation, and allowlisted workspace paths.

## Context policy

- The configured per-session budget defaults to 64,000 estimated tokens.
- At execution time that budget is clamped to cached provider model context metadata when available.
- Estimates are deterministic and intentionally labeled as estimates.
- Generic compaction preserves recent messages verbatim and adds an extractive summary record for older turns.
- Original transcript rows are never deleted or rewritten by compaction.
- The UI renders the summary boundary and current estimated context budget.
- The runtime loads the newest summary plus messages after its compacted range, then conservatively fits that context inside the budget with response reserve.

## Usage policy

Agent calls carry session/run IDs into the existing usage log. The session header aggregates measured prompt/completion tokens. Costs derived from cached model prices are labeled `estimated`; missing reliable attribution is shown as `unavailable`. Claude subscription traffic remains off the cloud spend meter.

## Transfer and recovery

Exports use a strict version-1 JSON archive. Imports are bounded, validated, idempotent, and transactional. Archives can include conversation text, workspace paths, and Claude resume metadata and therefore must be treated as sensitive.

For a live backup, copy the SQLite file together with its `-wal` and `-shm` companions. Prefer stopping the server before copying. A failed schema migration rolls back and prevents startup use rather than partially advancing the schema.

## Acceptance evidence

Automated coverage includes schema/repository behavior, ordered/idempotent messages, cascade deletion, FTS search, export/import retries, legacy deterministic migration, strict public contracts, compaction planning and boundaries, usage attribution, runtime IDs, and preserved Claude/runtime security behavior.

Release gates:

- `npm test`
- `npx tsc --noEmit`
- `npm run build`
- `npm audit --omit=dev --audit-level=moderate`
- `git diff --check`
- browser migration/reload/search/export/import/compaction/Stop QA
- accessibility and independent blocker review
