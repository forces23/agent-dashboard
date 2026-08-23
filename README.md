# Agent OS — personal AI control plane

One continuing assistant and memory across OpenRouter models, local Ollama, and a Claude subscription. The shared runtime gives cloud/local models the same vault memory, web grounding, MCP tools, skills, subagents, weather, and image generation.

The v2 direction and delivery phases live in [`plan/v2/ROADMAP.md`](plan/v2/ROADMAP.md).

## What works now

- Auto-routed and explicitly selected model sessions through `/api/agent`.
- Claude subscription sessions through the local `claude` CLI.
- Linked markdown brain with staged write-back into `inbox/`.
- Web search, URL reading, configured feeds, citations, and retrieval provenance.
- Shared MCP registry, Claude skills/commands, and subagents.
- Image generation and a generated-media gallery.
- Usage metrics, spend limits, and benchmark-assisted routing.
- V2 production login, same-origin mutation protection, filesystem roots, and redacted MCP status.
- Durable SQLite conversations with lossless browser migration, FTS transcript search, versioned export/import, visible compaction, token budgets, and per-session usage.

## Local development

```bash
cp .env.example .env
# Set OPENROUTER_API_KEY, VAULT_PATH, and spend/search limits.
npm install
npm run dev
```

The development server binds to `127.0.0.1:3000`. Authentication is optional in development; set `AGENT_OS_ACCESS_TOKEN` if you want to exercise the login flow.

Checks:

```bash
npm test
npx tsc --noEmit
npm run build
```

## Production and tunneled deployment

Production fails closed unless both the access boundary and filesystem scope are configured:

```bash
AGENT_OS_ACCESS_TOKEN="$(openssl rand -hex 32)"
AGENT_OS_ALLOWED_ROOTS=/srv/projects,/srv/vault
npm run build
npm start
```

`npm start` binds to `127.0.0.1:3100`. Run the reverse proxy or Cloudflare Tunnel connector on the same host and point it at `http://127.0.0.1:3100`. Preserve the public `Host` header so redirects and same-origin checks use the external origin. Do not expose the Next.js port directly.

Browser login exchanges the configured token for an HttpOnly, SameSite=Strict cookie. Intentional API clients can instead send:

```text
Authorization: Bearer <AGENT_OS_ACCESS_TOKEN>
```

Cookie-authenticated state-changing API requests require a same-origin `Origin` header. Claude working directories and project capability discovery are restricted to `AGENT_OS_ALLOWED_ROOTS`; unrestricted Claude `bypassPermissions` mode is deliberately unavailable through the web application.

## Runtime map

- `app/api/agent/route.ts` + `lib/agent.ts` — primary OpenRouter/Ollama/direct-Anthropic agent loop.
- `app/api/claude/route.ts` — secondary Claude-subscription CLI stream, normalized to the shared event contract.
- `lib/agent-events.ts` + `lib/api-contracts.ts` — typed SSE transport and strict public request schemas.
- `lib/runtime-control.ts` + `lib/agent-retry.ts` — cancellation, timeouts, and safe pre-output escalation.
- `lib/tools.ts` — memory, grounding, media, weather, skills, subagents, and MCP tool plane.
- `lib/brain.ts` + `lib/vault.ts` — linked markdown memory and always-on profile.
- `lib/router.ts` + `lib/bench.ts` — task classification and model selection.
- `lib/security.ts` + `middleware.ts` — production access and request boundary.
- `lib/filesystem-security.ts` — approved local filesystem roots.
- `lib/conversations.ts` + `app/api/sessions/**` — versioned private SQLite storage, search, transfer, compaction, and usage APIs.
- `components/SessionsProvider.tsx` — optimistic session cache and one-time `agentos.sessions.v1` importer; SQLite is authoritative.

## Durable conversation operations

Conversation data defaults to `data/agent-os.sqlite` and never belongs under `public/`. Set `AGENT_OS_DB_PATH` to a path on a persistent local volume when deploying. Node 22.13 or newer is required for built-in `node:sqlite`.

On first browser load, legacy `agentos.sessions.v1` data is validated and imported idempotently. The original localStorage value is deliberately retained; only a separate acknowledgement marker is written after the server confirms the import. The sidebar provides transcript search plus JSON export/import controls. Archives contain private conversation content and local metadata, so handle them as sensitive files.

SQLite starts with foreign keys, WAL journaling, a busy timeout, schema-version tracking, and transactional multi-record changes. Back up the database and its `-wal`/`-shm` companions together while the server is running, or stop the server before copying the main file.

## Important limitations

- Token totals are measured when providers report them; cloud cost is clearly labeled estimated when derived from cached pricing, and unavailable when attribution is not reliable.
- Extractive context compaction is deliberately reversible: original transcript rows remain readable/exportable and the generated boundary is shown as a context-summary message.
- The system map reports live registry/provider status but is not a process-health monitor.
- Video generation is not implemented.
