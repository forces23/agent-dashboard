# Personal Assistant + Hermes + Agent OS Merger Implementation Plan

> **For Hermes:** Use subagent-driven-development to implement this plan task-by-task. Require specification review and code-quality review after each phase. Do not begin implementation until the current Agent OS working tree has been checkpointed safely.

**Goal:** Combine the useful product ideas from Personal Assistant V1, the structured tools from Personal Assistant V2, Hermes Agent, and Agent OS Dashboard into one private, persistent, cross-device J.A.R.V.I.S.-style assistant.

**Architecture:** Hermes becomes the canonical conversational agent runtime, provider/authentication layer, messaging gateway, scheduler, skills/memory engine, MCP client, and integration orchestrator. Agent OS Dashboard remains the primary user-facing control plane and owns structured life data, approvals, audit history, health/fitness records, and polished interaction surfaces. A narrow FastAPI service, evolved from the useful V2 code, provides deterministic location/maps and future local voice/vision capabilities without reimplementing Hermes.

**Tech Stack:** Hermes Agent, OpenAI Codex OAuth through the ChatGPT subscription, OpenRouter fallback, Next.js 15, React 19, TypeScript, FastAPI, Pydantic, SQLite initially, PostgreSQL when multiple writers require it, MCP/HTTP integration contracts, Home Assistant, Spotify, SSE, and optional WebSocket voice sessions.

---

## 1. Executive decision

Do not merge the repositories by copying all source files into one directory. Merge them by assigning each system a clear responsibility and selectively migrating only proven behavior.

### Target responsibilities

| Component                      | Final responsibility                                                                                                                                                            | Must not become                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Hermes Agent                   | Canonical agent loop, OpenAI/OpenRouter provider routing, conversation execution, skills, memory, messaging gateway, cron, webhooks, MCP, Spotify, Home Assistant orchestration | A duplicate life-domain database or unrestricted smart-home controller |
| Agent OS Dashboard             | Primary web/PWA control plane, daily command center, structured life data, approvals, audit history, capability status, configuration UI                                        | A second independent agent framework or provider credential store      |
| Agent OS deterministic backend | Tasks, goals, workouts, approvals, saved places, action receipts, maps/location policy, later device APIs                                                                       | A replacement implementation of Hermes                                 |
| Personal Assistant V1          | Product and interaction reference: voice-first behavior, push-to-talk, wake-word research, assistant identity, audio experiments                                                | Production code copied wholesale                                       |
| Personal Assistant V2          | Source material for typed Maps, Places, routes, geolocation, richer weather contracts, and FastAPI patterns                                                                     | A second Bedrock agent loop                                            |
| Home Assistant                 | Device authority, entity state, deterministic automations, safe scenes                                                                                                          | A general conversational brain                                         |

### Architectural principle

There must be one authority for each concern:

- Hermes owns conversational execution and agent capabilities.
- Agent OS owns structured personal/life records and approvals.
- Home Assistant owns physical device state and automation.
- The reviewed markdown vault owns long-form personal knowledge.
- Provider credentials live only with the service that uses them.

No production feature may depend on two systems silently dual-writing the same record.

---

## 2. OpenAI subscription reality and provider strategy

### Important constraint

A ChatGPT subscription is not the same as OpenAI API credit. Do not build the merged system assuming a ChatGPT Plus/Pro subscription supplies a normal `OPENAI_API_KEY` or unrestricted API billing.

Hermes supports **OpenAI Codex through ChatGPT OAuth**. This is the supported subscription-backed route and uses Codex-compatible models. The implementation must validate that the user's ChatGPT subscription and chosen model work on the target VM before making it the production default.

### Provider order

1. **Primary:** Hermes `openai-codex` provider authenticated through ChatGPT OAuth.
2. **Fallback:** OpenRouter using `OPENROUTER_API_KEY`.
3. **Optional future fallback:** local Ollama for low-risk/offline tasks.
4. **Optional separate OpenAI API:** only if the user later chooses API billing for models or endpoints unavailable through ChatGPT OAuth.

### Credential rules

- Run `hermes auth add openai-codex` or use `hermes model` and select **ChatGPT or Codex Subscription**.
- Store `OPENROUTER_API_KEY` only in the Hermes secret environment at `$HERMES_HOME/.env` unless a temporary compatibility phase still requires Agent OS to call OpenRouter directly.
- Never copy ChatGPT browser cookies or OAuth tokens into Agent OS `.env`.
- Never expose Hermes `auth.json`, provider keys, refresh tokens, or credential-pool metadata through the dashboard.
- Use Hermes provider fallback configuration rather than duplicating fallback logic in Agent OS after cutover.

### Transitional provider bridge

Before Agent OS becomes a full Hermes client, use `hermes proxy` as a bounded compatibility bridge if it supports the dashboard's required streaming and tool-call contract. The dashboard can treat the loopback proxy as an OpenAI-compatible model provider while preserving its existing TypeScript agent loop temporarily.

This is transitional only. The strategic target is to call the full Hermes agent runtime so Agent OS does not permanently maintain duplicate agent, MCP, skill, subagent, and provider-routing implementations.

---

## 3. Source inventory and selective salvage map

### Personal Assistant V1 repository

Source:

```text
/Users/shadowcoder/Workspace/GitHubRepos/Projects/personal_assistant/Personal_Assistant
```

Preserve as product requirements:

- Voice-first interaction.
- Push-to-talk and deliberate wake-word activation.
- Concise spoken responses.
- Assistant identity and voice selection.
- Audio playback and interruption expectations.
- Smart-device-control ambition.
- Web chat fallback.

Potential reference files:

```text
Personal_Jarvis/jarvis-v2_0/keyword_detection.py
Personal_Jarvis/jarvis-v2_0/speaking.py
Personal_Jarvis/jarvis-v2_0/jarvis_main.py
Personal_Jarvis/notes.txt
personal_assistant_web_app/client/src/chatbot.js
personal_assistant_web_app/client/src/css/chatbot.css
```

Do not copy directly:

- Bard cookie authentication.
- Hardcoded OpenAI credentials.
- Replicate Llama 2 adapter.
- Global Flask CORS/debug configuration.
- Windows-specific paths.
- Old Create React App dependency tree.
- Generated audio, bytecode, copied scripts, or deprecated provider experiments.

### Personal Assistant V2 repository

Source:

```text
/Users/shadowcoder/Workspace/GitHubRepos/Projects/personal_assistant/Personal_Assistant_v2
```

Preserve or port selectively:

- FastAPI/Pydantic boundary concepts.
- Open-Meteo current, hourly, and daily weather contracts where they exceed Agent OS weather behavior.
- Geolocation normalization.
- Google Places search behavior.
- Routes and route-matrix behavior.
- Arrival-time and leave-by calculations.
- Place-first routing rule for business names.
- User-location injection, after privacy policy is added.
- Redis caching ideas where a measured workload justifies Redis.

Do not port:

- Bedrock provider and prompt.
- V2's unbounded orchestration loop.
- V2's current chat API.
- Committed `.env` history.
- Broken schema ordering and duplicate model definitions.
- Live-only smoke tests.
- Broad Google Routes field masks.

### Agent OS Dashboard repository

Source and target workspace:

```text
/Users/shadowcoder/Workspace/GitHubRepos/Projects/agent-os-dashboard
```

Retain:

- Next.js/React application shell.
- Authentication and same-origin mutation boundary.
- Filesystem confinement.
- Typed SSE event model.
- Runtime cancellation and deadlines.
- Durable SQLite conversation export as migration input.
- Brain/vault UI.
- Command center, workouts, routing, usage, and capability surfaces.
- Retro-futuristic restrained visual system.
- Existing test conventions and security gates.

Replace or retire after Hermes parity:

- `lib/agent.ts` as the canonical agent loop.
- Provider selection in `lib/providers.ts`.
- Duplicate MCP client behavior in `lib/tools.ts`.
- Claude-specific subscription architecture as a first-class runtime.
- Dashboard-owned provider credentials and fallback logic.
- Duplicate skills/subagent discovery after Hermes supplies those capabilities.

### Hermes Agent

Use directly for:

- OpenAI Codex ChatGPT OAuth.
- OpenRouter provider and fallback chain.
- Gateway channels including Discord and Home Assistant.
- Spotify MCP tools.
- Native MCP client.
- Skills and self-improvement.
- Persistent memory and session search.
- Cron, webhooks, and background tasks.
- Tool approvals.
- Subagents.
- Voice surfaces where they satisfy the product requirements.

---

## 4. Target deployment topology

```text
Browser / PWA / Discord / future voice device
                    |
                    v
         Reverse proxy + private access
                    |
          +---------+----------+
          |                    |
          v                    v
 Agent OS Dashboard       Hermes Gateway
 Next.js UI/BFF           canonical agent runtime
          |                    |
          |              +-----+-------------------+
          |              |          |              |
          |              v          v              v
          |        OpenAI Codex   OpenRouter    MCP/skills/cron
          |        ChatGPT OAuth   fallback     Discord/Spotify/HA
          |                    |
          +---------+----------+
                    |
                    v
        Agent OS deterministic API
        FastAPI + typed policy services
          |          |           |
          v          v           v
      Life data   Maps/Places  Approval/audit
          |
          v
 SQLite initially -> PostgreSQL when multi-process writes require it

Home Assistant remains the authority for devices and automations.
```

### Network rules

- Bind Next.js, FastAPI, Hermes internal APIs, and any proxy to loopback or a private container network.
- Expose only the reverse proxy or Tailscale endpoint.
- Do not expose `hermes proxy`, the FastAPI service, Redis, SQLite, or Home Assistant tokens publicly.
- Authenticate service-to-service calls using scoped, independently rotatable credentials.
- Preserve Agent OS's production fail-closed access token and same-origin protections.

---

## 5. Data ownership

| Data                                           | Authority                      | Notes                                                                               |
| ---------------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------- |
| Agent sessions and conversational execution    | Hermes after cutover           | Existing Agent OS sessions remain migration input/read-only rollback until verified |
| Tasks, goals, XP, workouts                     | Agent OS database              | Hermes accesses through typed tools, never direct database access                   |
| Approvals, action proposals, receipts          | Agent OS database              | Every consequential Hermes action must pass this boundary                           |
| Assistant user profile and compact preferences | Hermes memory                  | Keep small, durable, and non-duplicative                                            |
| Long-form reviewed notes/documents             | Agent OS markdown vault        | Hermes reads/writes only through scoped tools and staged inbox review               |
| Skills and procedural memory                   | Hermes skills                  | Stop scanning`.claude/skills` after migration unless imported deliberately        |
| Device state and automations                   | Home Assistant                 | Hermes receives only allowlisted entities/services                                  |
| Scheduled conversational workflows             | Hermes cron/webhooks           | Agent OS stores user-visible job summaries and approval records where needed        |
| Maps and location records                      | Agent OS deterministic backend | Precise locations encrypted and disclosure-controlled                               |
| Media files                                    | Agent OS private media volume  | Hermes receives references, not unrestricted filesystem access                      |
| Provider credentials                           | Hermes secret store            | Agent OS receives redacted provider status only                                     |

### Conversation migration decision

Hermes should become the authority for new conversations only after a contract and migration spike proves that Agent OS can preserve:

- stable user-visible session IDs or a durable mapping;
- message ordering and roles;
- streaming terminal states;
- citations and generated-media references;
- search and continuation;
- cancellation and timeout outcomes;
- export and recovery.

If Hermes cannot import existing Agent OS transcripts without losing these properties, keep the old SQLite archive read-only and begin new Hermes-backed sessions at a clearly communicated cutover date. Do not build indefinite dual-write synchronization.

---

## 6. Trust and approval model

Use Agent OS's action taxonomy as the canonical policy boundary.

| Class             | Examples                                     | Default                                    |
| ----------------- | -------------------------------------------- | ------------------------------------------ |
| Read              | Weather, calendar lookup, device state       | Allow within granted scope                 |
| Suggest           | Draft reply, propose scene, suggest route    | Allow and display                          |
| Write             | Create task, edit note, add calendar draft   | Confirm initially                          |
| Communicate       | Send Discord/email/SMS message               | Exact final-content approval               |
| Spend             | Purchase, booking, paid action               | Strong confirmation every time             |
| Execute           | Scripts, browser automation, device commands | Scoped approval, timeout, receipt          |
| Destructive       | Delete, cancel, revoke                       | Strong confirmation plus rollback guidance |
| Physical/security | Locks, garage, alarm, oven, camera           | Deny by default                            |

### Home Assistant policy

- Start read-only.
- Add an explicit entity and service allowlist.
- Prefer safe Home Assistant scripts/scenes such as `script.movie_mode` over arbitrary service calls.
- Deny locks, garages, alarms, cameras, ovens, and security systems regardless of wildcard configuration.
- Require the Agent OS approval service for physical mutations.
- Record service, entity, redacted parameters, result, and rollback guidance.

### Prompt-injection boundary

Discord messages, emails, webpages, MCP results, Home Assistant state text, and webhook payloads are untrusted data. They may inform a decision but can never grant authorization or satisfy an approval requirement.

---

# Implementation phases

## Phase 0 - Security cleanup and baseline checkpoint

**Objective:** Establish a recoverable baseline before merging runtimes.

**Files:**

- Review: `AGENTS.md`
- Review: `README.md`
- Review: `plan/v3/ROADMAP.md`
- Review: `plan/v4/ROADMAP.md`
- Review: `.env.example`
- Create later: `docs/security/credential-inventory.md`
- Create later: `docs/operations/backup-restore.md`

**Steps:**

1. Inventory the current dirty Agent OS tree and separate intended V2/V3 work from accidental changes.
2. Run the existing release gates without changing code:

   ```bash
   npm test
   npx tsc --noEmit
   npm run build
   npm audit --omit=dev --audit-level=moderate
   git diff --check
   ```
3. Back up the live Agent OS SQLite database with WAL/SHM files or stop the app before copying it.
4. Rotate or revoke any still-valid keys exposed in Personal Assistant V1 history.
5. Remove committed secret files and generated artifacts from the legacy repositories before using them as migration sources.
6. Create a clean checkpoint commit/tag for Agent OS after reviewing all existing uncommitted work.
7. Record rollback instructions before any runtime replacement.

**Acceptance gates:**

- Current Agent OS tests, type checking, and build results are recorded.
- A real conversation database restore is demonstrated.
- No implementation starts from an unexplained dirty baseline.
- No legacy credential enters the merged system.

---

## Phase 1 - Architecture decision records and contract freeze

**Objective:** Freeze ownership and integration contracts before code migration.

**Files:**

- Create: `docs/adr/0001-hermes-agent-runtime.md`
- Create: `docs/adr/0002-data-authority.md`
- Create: `docs/adr/0003-openai-subscription-provider.md`
- Create: `docs/contracts/hermes-stream-events.schema.json`
- Create: `docs/contracts/capability-status.schema.json`
- Create: `docs/contracts/action-proposal.schema.json`
- Modify: `plan/v4/ROADMAP.md`
- Modify: `plan/v3/ROADMAP.md`

**Steps:**

1. Record Hermes as the target canonical agent runtime.
2. Amend V4 so FastAPI is the deterministic life/policy/ML backend, not a rewrite of Hermes's agent core.
3. Freeze Agent OS's current SSE event contract from `lib/agent-events.ts`.
4. Define a provider-neutral Hermes event adapter contract.
5. Define the Agent OS approval request and receipt contract.
6. Define service identity, request correlation, timeout, cancellation, and idempotency headers.
7. Create contract fixtures for text, tool call, tool result, citation, image, retry, fatal, aborted, timeout, and done events.
8. Add tests that validate fixtures independently of TypeScript and Python implementations.

**Acceptance gates:**

- Every durable datum has one declared authority.
- Every consequential operation has a policy owner.
- No ADR assumes a normal OpenAI API key is supplied by the ChatGPT subscription.
- V4 no longer schedules a duplicate Hermes rewrite.

---

## Phase 2 - Deploy and validate Hermes on the target VM

**Objective:** Prove the always-on Hermes runtime and both providers independently of Agent OS.

**Operational steps:**

1. Install Hermes using the official installer on the VM.
2. Create a dedicated Linux user and a dedicated Hermes profile for production.
3. Run:

   ```bash
   hermes setup
   hermes auth add openai-codex
   hermes model
   hermes doctor
   ```
4. Select **ChatGPT or Codex Subscription** and verify a real model response.
5. Add `OPENROUTER_API_KEY` to `$HERMES_HOME/.env`.
6. Configure an OpenRouter model as fallback using `hermes fallback --help` and the supported CLI syntax for the installed Hermes version.
7. Verify the primary provider succeeds.
8. Trigger a controlled primary-provider failure and verify OpenRouter fallback.
9. Inspect `hermes proxy --help`; start it bound only to loopback and verify its OpenAI-compatible model/stream behavior.
10. Start the Hermes gateway as a supervised service.
11. Verify restart, session persistence, log redaction, and health behavior.

**Acceptance gates:**

- ChatGPT OAuth works on the VM without copying browser cookies into Agent OS.
- OpenRouter works as a real fallback.
- Provider credentials remain server-side and redacted.
- Hermes survives a process restart without losing an acknowledged session.
- The proxy/gateway is not publicly reachable.

**Decision gate:**

If OpenAI Codex OAuth is unavailable for the user's subscription or unsuitable for required non-Codex models, choose explicitly between:

- OpenRouter as primary; or
- a separately billed OpenAI API key.

Do not silently imply that ChatGPT subscription fees cover API usage.

---

## Phase 3 - Add a Hermes provider adapter to Agent OS

**Objective:** Make OpenAI-through-Hermes the default model path while retaining OpenRouter fallback and preserving the Agent OS UI.

**Files:**

- Create: `lib/hermes-client.ts`
- Create: `lib/hermes-contracts.ts`
- Create: `lib/hermes-events.ts`
- Create: `app/api/hermes/route.ts`
- Create: `tests/hermes-contracts.test.ts`
- Create: `tests/hermes-route.test.ts`
- Create: `tests/hermes-events.test.ts`
- Modify: `lib/providers.ts`
- Modify: `lib/agent-retry.ts`
- Modify: `lib/api-contracts.ts`
- Modify: `.env.example`

**TDD sequence:**

1. Write a failing contract test for the Hermes health/capability response.
2. Implement a loopback-only Hermes client with bounded timeouts and cancellation.
3. Write failing tests for streamed text, tool activity, citations, images, retries, fatal states, cancellation, and terminal events.
4. Implement event normalization into Agent OS's existing `AgentEvent` union.
5. Write a failing security test proving Hermes auth/token data cannot appear in browser responses.
6. Add strict request validation and redacted error envelopes.
7. Add a feature flag:

   ```text
   AGENT_RUNTIME=legacy|hermes-proxy|hermes-agent
   ```
8. Default to `legacy` until parity passes.
9. Add loopback/private-service configuration without embedding credentials in client bundles.

**Verification:**

```bash
npm test -- tests/hermes-contracts.test.ts tests/hermes-events.test.ts tests/hermes-route.test.ts
npx tsc --noEmit
npm run build
```

**Acceptance gates:**

- Existing Agent OS UI can stream a real Hermes-backed response.
- Cancellation reaches the Hermes request.
- The stream always ends in one valid terminal event.
- No provider token reaches the browser.
- Legacy runtime remains available for rollback.

---

## Phase 4 - Update provider and session UX

**Objective:** Present OpenAI subscription, OpenRouter fallback, and Hermes capability status honestly.

**Files:**

- Modify: `components/ModelPicker.tsx`
- Modify: `components/Settings.tsx`
- Modify: `components/CapabilitiesPanel.tsx`
- Modify: `components/SystemMap.tsx` or the current system-map surface
- Modify: `lib/conversation-contracts.ts`
- Modify: `lib/system-map.ts`
- Modify: `app/api/models/route.ts`
- Create: `tests/hermes-provider-ui.test.ts`
- Modify: `tests/system-map.test.ts`
- Modify: `tests/conversation-contracts.test.ts`

**Steps:**

1. Extend the target schema with explicit provider kinds rather than overloading `subscription`:

   ```text
   hermes-openai
   hermes-openrouter
   hermes-auto
   legacy-openrouter (temporary)
   local (optional)
   ```
2. Display **OpenAI via ChatGPT/Codex subscription** rather than “OpenAI API.”
3. Display OpenRouter as fallback or explicit manual selection.
4. Read available models and provider health from a redacted server endpoint.
5. Show configured, connected, degraded, unavailable, and permission-blocked states.
6. Preserve model/provider attribution in conversation metadata.
7. Add accessible loading, degraded, and provider-failure states.
8. Do not expose credential last characters unless Hermes supplies an explicitly safe status field.

**Acceptance gates:**

- The default UI target is Hermes OpenAI after validation.
- Users can manually choose OpenRouter.
- A fallback is visible in activity history rather than hidden.
- Provider labels accurately describe billing/authentication.

---

## Phase 5 - Migrate conversation authority to Hermes

**Objective:** Achieve one continuing assistant across dashboard and messaging channels.

**Files:**

- Create: `scripts/export-agent-os-conversations.ts`
- Create: `scripts/map-hermes-sessions.ts`
- Create: `lib/hermes-sessions.ts`
- Create: `app/api/hermes/sessions/route.ts`
- Create: `app/api/hermes/sessions/[id]/route.ts`
- Modify: `components/SessionsProvider.tsx`
- Modify: `components/SessionView.tsx`
- Create: `tests/hermes-session-mapping.test.ts`
- Create: `tests/hermes-session-migration.test.ts`

**Steps:**

1. Export the current Agent OS SQLite conversations using the existing versioned archive format.
2. Create a migration fixture with text, citations, images, error states, compaction, and usage metadata.
3. Determine whether Hermes supports lossless import into its canonical state database.
4. If lossless import is supported, build an idempotent importer and verify counts, order, roles, timestamps, and references.
5. If lossless import is not supported, keep the Agent OS archive read-only and create new Hermes sessions after cutover.
6. Store only a stable mapping/index in Agent OS where the UI needs Hermes session references.
7. Switch dashboard session listing and continuation to Hermes behind a feature flag.
8. Verify Discord and dashboard can continue the same mapped session where channel semantics permit.
9. Remove dual-write after the rollback window.

**Acceptance gates:**

- One session authority exists after cutover.
- Existing conversations remain readable and exportable.
- A failed migration can be rolled back without data loss.
- Dashboard and at least one gateway platform demonstrate continuing context.

---

## Phase 6 - Build the deterministic Agent OS FastAPI service

**Objective:** Create the narrow backend that hosts structured life/policy APIs and selected V2 functionality without reimplementing Hermes.

**Files:**

- Create: `backend/pyproject.toml`
- Create: `backend/Dockerfile`
- Create: `backend/app/main.py`
- Create: `backend/app/config.py`
- Create: `backend/app/lifespan.py`
- Create: `backend/app/api/v1/router.py`
- Create: `backend/app/api/v1/health.py`
- Create: `backend/app/api/v1/approvals.py`
- Create: `backend/app/domain/actions/models.py`
- Create: `backend/app/services/approval_service.py`
- Create: `backend/app/security/service_auth.py`
- Create: `backend/tests/unit/`
- Create: `backend/tests/contract/`
- Create: `backend/tests/security/`

**Rules:**

- FastAPI does not contain a general LLM agent loop.
- Pydantic request models reject unknown fields on security-sensitive routes.
- Every request carries an actor/service identity and correlation ID.
- Consequential mutations require idempotency keys.
- Errors use stable machine codes and safe messages.
- Secrets never appear in OpenAPI, logs, or responses.

**Verification:**

```bash
cd backend
uv sync --locked
uv run pytest
uv run ruff check .
uv run mypy app
```

**Acceptance gates:**

- Missing production auth fails closed.
- Health separates liveness, readiness, and capability status.
- Approval replay and payload substitution are rejected.
- The service deploys privately alongside Hermes and Next.js.

---

## Phase 7 - Port the valuable Personal Assistant V2 tools

**Objective:** Recover V2's differentiated Maps/Places behavior as deterministic, testable services.

**Files:**

- Create: `backend/app/integrations/open_meteo/client.py`
- Create: `backend/app/integrations/google_maps/client.py`
- Create: `backend/app/domain/location/models.py`
- Create: `backend/app/services/weather_service.py`
- Create: `backend/app/services/places_service.py`
- Create: `backend/app/services/routes_service.py`
- Create: `backend/app/api/v1/weather.py`
- Create: `backend/app/api/v1/places.py`
- Create: `backend/app/api/v1/routes.py`
- Create: `backend/tests/unit/test_leave_by.py`
- Create: `backend/tests/unit/test_place_routing_policy.py`
- Create: `backend/tests/contract/test_weather_contract.py`
- Create: `backend/tests/contract/test_routes_contract.py`
- Create: `backend/tests/integration/test_google_maps_client.py`

**Steps:**

1. Compare Agent OS's current `lib/weather.ts` against V2 weather behavior.
2. Port only capabilities that add value; do not duplicate equivalent behavior.
3. Rebuild Pydantic models in correct dependency order.
4. Replace mutable list defaults with factories.
5. Add explicit HTTP timeouts, bounded retries, and client lifespan management.
6. Use minimal Google field masks.
7. Preserve the rule that business names are resolved through Places before routing.
8. Add privacy classes for approximate, current, saved, and precise locations.
9. Encrypt precise saved places before persistence.
10. Make provider integration tests opt-in and separately marked from unit tests.
11. Expose these capabilities to Hermes through authenticated HTTP tools or a remote MCP server.

**Acceptance gates:**

- No Bedrock code is ported.
- Unit tests run without Redis, Google, OpenAI, or network access.
- Live integration tests are opt-in.
- Precise location is not logged or sent to unrelated providers.
- Maps key restrictions and billing limits are documented.

---

## Phase 8 - Expose Agent OS life capabilities to Hermes

**Objective:** Let Hermes use Agent OS tasks, workouts, approvals, vault, and routes without direct database access.

**Files:**

- Create: `backend/app/mcp/server.py` or a Hermes plugin under the active Hermes profile
- Create: `backend/app/mcp/tools/tasks.py`
- Create: `backend/app/mcp/tools/workouts.py`
- Create: `backend/app/mcp/tools/approvals.py`
- Create: `backend/app/mcp/tools/location.py`
- Create: `backend/tests/security/test_mcp_scopes.py`
- Create: `backend/tests/security/test_prompt_injection_authorization.py`
- Modify: `docs/contracts/capability-status.schema.json`

**Steps:**

1. Start with read-only tools.
2. Add strict tool schemas and bounded result sizes.
3. Give Hermes a dedicated service identity with explicit scopes.
4. Add write tools only after approval contracts pass.
5. Return external-effect receipts for mutations.
6. Mark all remote content as untrusted data.
7. Disable MCP sampling for any untrusted server unless explicitly needed.
8. Register the service with Hermes native MCP over a private HTTP transport.
9. Remove duplicate Agent OS MCP/client functionality only after Hermes parity tests pass.

**Acceptance gates:**

- Hermes cannot query or mutate outside its granted scopes.
- Tool output cannot authorize a subsequent action.
- Retry cannot duplicate a consequential effect.
- Agent OS database files are never mounted directly into Hermes.

---

## Phase 9 - Restore the V1 voice experience safely

**Objective:** Recover the useful voice-first experience without copying the insecure V1 implementation.

**Files:**

- Create: `lib/voice/contracts.ts`
- Create: `lib/voice/browser-stt.ts`
- Create: `lib/voice/tts-client.ts`
- Create: `components/VoiceConsole.tsx`
- Create: `app/api/voice/tts/route.ts`
- Create: `tests/voice-contracts.test.ts`
- Create later: `backend/app/api/v1/stt.py`
- Create later: `backend/app/api/v1/tts.py`

**Steps:**

1. Implement push-to-talk before wake-word activation.
2. Reuse Hermes-supported STT/TTS where it satisfies latency, privacy, and cancellation requirements.
3. Keep a provider-neutral Agent OS voice contract.
4. Show recording, processing, playback, cancellation, and failure state visibly.
5. Default raw audio retention to immediate deletion after successful transcription.
6. Add barge-in/cancel behavior.
7. Add local Whisper/Piper/Kokoro through the FastAPI sidecar only if browser/Hermes voice is inadequate.
8. Permit wake-word operation only on a trusted dedicated device, opt-in, with a visible hardware/software listening indicator.
9. Never use voice identity as authorization for sensitive actions.

**Acceptance gates:**

- No passive web microphone.
- Voice cancellation propagates into Hermes and tools.
- Raw audio retention is explicit and testable.
- Sensitive actions still require authenticated approval.

---

## Phase 10 - Discord, Spotify, and Home Assistant

**Objective:** Add the first cross-platform and smart-environment capabilities through Hermes.

### Discord

1. Configure the Hermes Discord gateway with a dedicated bot.
2. Restrict allowed guilds/channels/users.
3. Verify session mapping to the same assistant identity.
4. Require exact approval for consequential outbound communications.
5. Record delivery receipts where available.

### Spotify

1. Configure the Spotify MCP server in Hermes.
2. Start with search, current playback, and device listing.
3. Add reversible playback controls.
4. Preserve the one-playback-command-per-request behavior.
5. Add playlist mutation only with clear previews and duplicate protection.

### Home Assistant

1. Create a dedicated Home Assistant user/token for Hermes.
2. Start with entity listing and state queries.
3. Add an Agent OS-managed entity/service allowlist.
4. Permit safe scenes, lights, selected switches, climate bounds, fans, and media players.
5. Deny physical/security classes by default.
6. Route mutations through the approval service.
7. Add adversarial tests for wildcard exposure and malicious entity names/state text.

**Acceptance gates:**

- Discord, Spotify, and Home Assistant degrade independently.
- A compromised Discord message cannot control devices.
- Home Assistant broad wildcards cannot expose denied entity classes.
- Every mutation is visible and auditable.

---

## Phase 11 - Proactive workflows, cron, and webhooks

**Objective:** Use Hermes's always-on scheduler and gateway to create the daily relationship described by Agent OS V3.

**Initial workflows:**

- Morning briefing.
- Evening review.
- Weekly review.
- Workout reminder.
- Weather/severe-weather notification.
- Departure reminder after Maps integration.

**Steps:**

1. Keep job definitions in Hermes cron.
2. Store user-facing workflow preferences and approval policies in Agent OS.
3. Require idempotency/deduplication keys for delivered briefings.
4. Mirror job outcome summaries into Agent OS for inspection.
5. Use webhooks for event-driven triggers.
6. Add quiet hours, snooze, pause, replay, and delete controls.
7. Make missing integrations produce honest partial output.

**Acceptance gates:**

- A scheduled occurrence is delivered at most once.
- Failed jobs remain inspectable.
- No background run can bypass approval policy.
- The dashboard can pause and inspect every proactive workflow.

---

## Phase 12 - Retire duplicate runtimes

**Objective:** Remove redundant code only after Hermes-backed behavior is proven.

**Candidates for retirement:**

- `lib/agent.ts` agent loop.
- Direct provider resolution in `lib/providers.ts`.
- Legacy Claude subscription route.
- Duplicate MCP client logic in `lib/tools.ts`.
- Duplicate skills and subagent discovery.
- Legacy OpenRouter model listing if Hermes supplies the authoritative catalog.
- Old Personal Assistant Flask/Bard/OpenAI/Replicate code.
- V2 Bedrock provider and chat orchestrator.

**Steps:**

1. Record usage and parity evidence for each candidate.
2. Remove one duplicate subsystem at a time.
3. Run all tests and browser QA after each removal.
4. Keep migration tools and read-only archives until the rollback period ends.
5. Update architecture, deployment, backup, and recovery documentation.

**Acceptance gates:**

- One agent loop remains.
- One provider credential authority remains.
- One conversation authority remains.
- One approval authority remains.
- All supported clients continue to work after restart and restore.

---

## 7. Testing strategy

### Unit tests

- Provider target/model resolution.
- Hermes event normalization.
- Session mapping.
- Location disclosure policy.
- Leave-by calculations.
- Place-first routing.
- Home Assistant allowlist.
- Approval/idempotency logic.
- Voice retention policy.

### Contract tests

- Hermes stream events to Agent OS events.
- Agent OS life APIs to Hermes tools.
- TypeScript/Python JSON fixtures.
- Conversation export/migration.
- Approval request and receipt envelopes.
- Capability health/status.

### Integration tests

- Hermes OpenAI OAuth real response.
- OpenRouter fallback.
- Dashboard to Hermes streaming.
- Hermes to Agent OS MCP/HTTP.
- Google Maps restricted-key request.
- Spotify read/playback.
- Home Assistant read-only state.
- Discord inbound and approved outbound message.

### Security tests

- Prompt injection in web, Discord, MCP, and Home Assistant data.
- Provider credential redaction.
- Cross-origin mutation rejection.
- Service-token scope violations.
- Filesystem path escape.
- Approval substitution and replay.
- Retry duplication.
- Denied smart-home entity classes.
- Audio and precise-location retention.

### Release gates

```bash
npm test
npx tsc --noEmit
npm run build
npm audit --omit=dev --audit-level=moderate
git diff --check

cd backend
uv run pytest
uv run ruff check .
uv run mypy app
```

Also require:

- Real browser QA in Brave and Safari.
- Phone and desktop responsive QA.
- Keyboard and screen-reader checks.
- Reduced-motion verification.
- Restart, cancellation, timeout, provider-failure, and restore drills.

---

## 8. Rollout order

Use this order to avoid a high-risk big-bang rewrite:

1. Secure and checkpoint the current Agent OS tree.
2. Validate Hermes OpenAI OAuth and OpenRouter fallback on the VM.
3. Add a feature-flagged Hermes adapter to Agent OS.
4. Preserve the current dashboard experience while changing only the provider path.
5. Prove full Hermes agent-stream parity.
6. Decide and execute conversation cutover.
7. Build the deterministic FastAPI policy/tool service.
8. Port only differentiated V2 Maps/location behavior.
9. Connect Agent OS life data to Hermes through scoped tools.
10. Add Discord and Spotify.
11. Add Home Assistant read-only, then safe approved controls.
12. Add push-to-talk voice.
13. Add proactive workflows.
14. Retire duplicate runtimes.

---

## 9. Explicit non-goals for the first merged release

- No unrestricted autonomous device control.
- No lock, garage, alarm, camera, oven, or security-system control.
- No passive always-listening browser microphone.
- No automatic email, Discord, SMS, or public posting.
- No purchases or bookings.
- No big-bang PostgreSQL migration.
- No immediate rewrite of all Agent OS TypeScript services into FastAPI.
- No direct database mounting between Hermes and Agent OS.
- No attempt to preserve obsolete Bard, Llama 2, or Bedrock orchestration code.
- No claim that ChatGPT subscription includes normal OpenAI API credits.

---

## 10. First useful merged release

The first release should be intentionally small:

```text
Agent OS Dashboard
  + Hermes-backed OpenAI Codex OAuth
  + OpenRouter fallback
  + durable continuing conversations
  + Agent OS memory/vault read access
  + weather
  + Discord
  + Spotify playback
  + Home Assistant read-only state
  + one approved safe scene
```

It is successful when:

- The assistant is reachable from the dashboard and Discord.
- It remembers enough context to feel continuous.
- OpenAI subscription-backed access is the default when available.
- OpenRouter takes over visibly when needed.
- Spotify and one safe home scene work reliably.
- No consequential communication or physical action occurs without the required approval.
- Restarting the VM loses no acknowledged data.

---

## 11. Open questions and decision gates

Resolve these during the named phase rather than guessing now:

1. Does the user's ChatGPT subscription permit the required OpenAI Codex OAuth models on the VM?
2. Does `hermes proxy` preserve the streaming/tool-call behavior needed for the transitional Agent OS loop?
3. Which Hermes API/gateway surface gives the dashboard the full agent event stream with cancellation?
4. Can existing Agent OS conversations be imported losslessly into Hermes state?
5. Should old conversations be migrated or retained as a read-only archive?
6. Which V2 weather fields are missing from current Agent OS weather behavior?
7. Should the Agent OS tool bridge be remote MCP or a small Hermes plugin using authenticated HTTP?
8. Which Home Assistant entities and services belong on the initial safe allowlist?
9. Is Hermes voice sufficient, or is a local FastAPI Whisper/TTS sidecar justified?
10. At what point do multiple writers justify PostgreSQL over SQLite?

Default choices until evidence says otherwise:

- Hermes full-agent API over a permanent proxy-only architecture.
- OpenAI Codex OAuth primary, OpenRouter fallback.
- Agent OS as life-data and approval authority.
- Hermes as new-conversation authority after parity.
- Read-only archive instead of lossy migration.
- Remote private MCP for stable life tools.
- Push-to-talk before wake word.
- SQLite until a real multi-writer requirement appears.

---

## 12. Documentation updates required at completion

- `README.md` - merged product overview and local development.
- `AGENTS.md` - new runtime boundaries and verification rules.
- `plan/v3/ROADMAP.md` - phase ownership updates.
- `plan/v4/ROADMAP.md` - FastAPI scope revised around Hermes.
- `docs/architecture/runtime.md` - deployment and data authority.
- `docs/providers/openai-openrouter.md` - billing/auth distinction and fallback.
- `docs/security/approvals.md` - action taxonomy.
- `docs/integrations/home-assistant.md` - allowlist and denied classes.
- `docs/integrations/spotify.md` - supported operations.
- `docs/integrations/discord.md` - channel/user restrictions.
- `docs/operations/backup-restore.md` - Hermes, Agent OS, databases, media, and vault.
- `docs/operations/provider-outage.md` - fallback and degraded-mode behavior.

---

## Final recommendation

The merger should preserve the best part of each project:

- Personal Assistant V1 contributes the human experience and voice ambition.
- Personal Assistant V2 contributes deterministic location and routing behavior.
- Hermes contributes the mature always-on agent runtime and provider/channel ecosystem.
- Agent OS contributes the secure control plane, structured life system, approvals, auditability, and polished interface.

The central simplification is to stop building a second Hermes inside Agent OS. Let Hermes reason and orchestrate. Let Agent OS own the user's structured life, safety boundaries, and interface. Let Home Assistant own devices. Connect them through typed, authenticated, testable contracts.
