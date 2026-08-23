# Local Personal Assistant Merger Implementation Plan

**Status:** Local-only execution plan  
**Date:** 2026-08-23  
**Working repository:** `/Users/shadowcoder/Workspace/GitHubRepos/Projects/agent-os-dashboard`  
**Purpose:** Merge the useful behavior of Agent OS Dashboard, Personal Assistant V1 (PA1), Personal Assistant V2 (PA2), and NOVA Chatbot into one assistant that runs locally on the Mac before any server deployment.

---

## Local-development technology stack

This is the full stack intended for the local merger. It deliberately builds on Agent OS instead of introducing another frontend, general agent backend, database server, or container platform. Items marked **existing** are already present in Agent OS; items marked **planned** are added only in the milestone that needs them.

### Stable-release audit policy

The runtime targets below were checked against the official Node.js and Python release pages on 2026-08-23.[1][2]

The web framework targets were checked against npm `latest` distribution tags rather than prerelease tags.[3][4][5]

The Python service and Hermes targets were checked against final PyPI metadata and the latest non-draft/non-prerelease Hermes GitHub release.[6][7]

- Use the latest **Active LTS** Node.js release for the project, not the newer short-lived `Current` line and never an odd/EOL line. The audited target is Node.js `24.19.0` LTS; Node.js `26.7.0` is newer but is still `Current`, so it is not the production target.[1]
- Use only registry `latest` releases. Never select npm `next`, `canary`, `preview`, `beta`, `rc`, `experimental`, or date-stamped development tags.
- Use the latest Python bugfix release, not a pre-release. The audited target is Python `3.14.7`; Python `3.15` is still a pre-release and is excluded.[2]
- Use only final PyPI releases. Do not pass `--pre`, install from an unreleased Git branch, or use alpha/beta/RC packages in the required stack.
- Re-run the audit immediately before dependency installation because registry versions can change after this plan date. Record the selected versions and source URLs in the implementation notes and lockfiles.
- “Latest stable” does not permit a blind upgrade. Major upgrades must pass the existing suite, typecheck, production build, security audit, and focused compatibility tests in an isolated checkpoint before becoming the project baseline. If a latest stable release is incompatible, pin the newest security-supported stable release that passes and document the blocker, upstream issue, and recheck condition.

### Stack at a glance

| Layer | Technology | Status | Role |
|---|---|---|---|
| Host platform | macOS | Existing | Local development and first acceptance environment |
| JavaScript runtime | Node.js `24.19.0` LTS | Planned baseline upgrade | Runs Next.js, tests, build tooling, and built-in SQLite support; avoid Node 26 Current for the project baseline |
| JavaScript package manager | npm with committed lockfile | Existing | Reproducible web dependency installation and scripts |
| Primary application | Next.js `16.3.2` App Router | Planned stable upgrade from installed `15.5.23` | Agent OS web/PWA, server-rendered application shell, and same-origin backend-for-frontend (BFF) API |
| UI runtime | React and React DOM `19.2.8` | Planned stable patch upgrade from installed `19.2.7` | Dashboard, conversations, composer, voice controls, citations, settings, and structured personal-data surfaces |
| Web language | TypeScript `7.0.2` with strict typed contracts | Planned stable major upgrade | Shared browser/server contracts and compile-time safety |
| Styling | Existing Agent OS CSS and design tokens | Existing, improve | Restrained retro-futuristic UI, responsive layout, visible focus, reduced motion, and accessible states without introducing a competing NOVA theme or UI framework |
| Runtime validation | Zod `4.4.3` | Existing and current stable | Validates browser/API requests, persisted records, runtime configuration, events, citations, and tool-facing data |
| Markdown and code | `react-markdown 10.1.0`, `remark-gfm 4.0.1`, `rehype-highlight 7.0.2`, and `highlight.js 11.12.0` | Existing except planned Highlight.js patch | Safe assistant prose, tables, links, and syntax-highlighted code; raw HTML remains disabled |
| Agent runtime | Hermes Agent `0.20.5` (`v2026.8.19`) | Planned stable update from installed `0.20.0` | Model access, orchestration, tools, skills, memory, and later channel/schedule support |
| Agent API | Hermes OpenAI-compatible Chat Completions API on loopback | Planned configuration | Server-to-server inference through `POST /v1/chat/completions` with SSE streaming and cancellation |
| Primary model authentication | OpenAI Codex OAuth through Hermes | Existing local authentication | Preferred local model path without placing model credentials in the browser |
| Optional model provider | OpenRouter through Hermes | Optional | Manually configured fallback/provider choice, not required for first local release |
| Tool protocol | Model Context Protocol with TypeScript SDK `1.30.0` and Python MCP `2.0.0` | Existing TypeScript SDK, planned Python adapter | Exposes narrow typed PA tools to Hermes without modifying Hermes core |
| Deterministic tool runtime | Python `3.14.7`, managed by `uv 0.12.5` | Planned after compatibility gate | Provider-neutral weather, geolocation, Places, Routes, and route-matrix services derived from PA2 |
| Optional future Python API | FastAPI `0.141.1` with Uvicorn `0.52.4` | Deferred behind an explicit consumer gate | Add a headless HTTP transport over the proven service layer only when Agent OS or another approved client actually needs direct typed HTTP access |
| Python schemas/config | Pydantic `2.13.4` and `pydantic-settings 2.15.0` | Planned | Strict request, response, provider, and local configuration contracts |
| Python HTTP client | HTTPX `0.28.1` | Planned | Async provider calls with explicit timeouts, bounded retries, and testable transports |
| Local MCP adapter | Python MCP/FastMCP `2.0.0` stdio server over the same service layer | Planned | Lets Hermes invoke PA2-derived tools without duplicating business logic |
| Primary application data | SQLite through Node's built-in `node:sqlite` | Existing | Durable Agent OS conversations and structured local data without Redis or a database server |
| Tool cache | None initially, then bounded in-process TTL only if measured | Planned policy | Avoids mandatory Redis and keeps local startup simple |
| Browser speech input | Web Speech API behind an Agent OS `SpeechInput` adapter | Planned from NOVA behavior | Push-to-talk transcription with capability detection, visible permission/listening state, and typed fallback |
| Browser speech output | Web Speech Synthesis API behind an Agent OS `SpeechOutput` adapter | Planned from PA1 goals | Reads final assistant prose, supports stop/barge-in, and stores no generated audio |
| Optional local speech | Whisper-class STT/TTS sidecar | Deferred optional | Added only if browser speech quality or privacy is insufficient; not required for initial local bring-up |
| Weather/geocoding | Open-Meteo APIs | Planned | First read-only typed tool path with no paid key required |
| Places/routes | Google Places API and Routes API | Planned optional | Nearby-place resolution, route matrices, travel time, and leave-time calculations using a newly configured local key |
| Unit/contract tests | Vitest `4.1.11` and TypeScript compiler `7.0.2` | Planned stable patch/major upgrades | RED-GREEN-REFACTOR for Agent OS, adapters, events, security, and contracts |
| Python tests/quality | pytest `9.1.1`, Ruff `0.16.4`, and mypy `2.3.1` | Planned | Unit, contract, integration, security, lint, and static type checks for PA tools |
| Browser E2E | Playwright `1.62.1` with `@axe-core/playwright 4.13.0` | Planned | Automated Chromium-compatible flow coverage for mobile viewports, streaming, cancellation, composer, citations, and microphone states; perform separate manual verification in Brave and Safari |
| Observability | Existing typed `AgentEvent` activity stream, redacted structured logs, and loopback health endpoints | Existing, improve | Honest runtime/tool state and diagnosable failures without logging prompts, secrets, precise locations, or raw provider payloads |
| Local process startup | Agent OS and Hermes as the two user-started processes; Hermes owns the PA-tools MCP child | Planned | Avoids a separate FastAPI listener and third terminal; later `npm run dev:stack` may supervise the two top-level processes without Docker |
| Source control | Git | Existing | Protects code, migrations, fixtures, and documentation; generated state and secrets remain untracked |

### Local process topology and ports

```text
Brave or Safari
    |
    | http://127.0.0.1:3000
    v
Agent OS - Next.js 15 / React 19 / TypeScript
    |-- same-origin route handlers and SSE translation
    |-- node:sqlite durable application data
    |-- Web Speech input and speech synthesis output
    |
    | authenticated server-to-server HTTP/SSE
    v
Hermes Agent API - http://127.0.0.1:8642
    |-- OpenAI Codex OAuth model path
    |-- memory, skills, tools, and orchestration
    |
    | stdio MCP
    v
PA tools - Python 3.14 / MCP / Pydantic / HTTPX
    |-- started by Hermes as a stdio child process
    |-- Open-Meteo
    +-- Google Places and Routes when configured
```

FastAPI/Uvicorn and port `8000` are not part of the required local process topology. They remain a future transport option over the same Python service layer.

All network listeners bind to `127.0.0.1`. The browser communicates only with Agent OS. Hermes credentials, provider credentials, and Maps credentials remain server-side and uncommitted.

### Contract boundaries

- **Browser to Agent OS:** same-origin JSON requests plus the existing typed streaming/event contract.
- **Agent OS to Hermes:** authenticated OpenAI-compatible HTTP/SSE through a server-only adapter with abort propagation, bounded timeouts, terminal-event normalization, and secret redaction.
- **Hermes to PA tools:** MCP over stdio with narrow typed schemas and read-only tools in the first release.
- **Agent OS persistence:** SQLite remains authoritative for dashboard conversations during the first local slice; no dual-write into an independent Hermes conversation store.
- **TypeScript to Python:** generated code sharing is not required. Zod and Pydantic contracts use explicit versioned JSON fixtures and contract tests to prevent drift.
- **Voice to conversation:** speech produces an editable text transcript that enters the exact same composer, authorization, runtime, persistence, and audit path as typed text.
- **Sources to messages:** citations are typed provenance records rendered by safe React components. Model-generated HTML is never trusted or inserted directly.

### Security and identity stack

- Preserve Agent OS's existing login/session, same-origin checks, request validation, filesystem confinement, and cancellation controls.
- Keep the Hermes bearer key and all provider keys in local uncommitted server-side environment files with placeholder-only `.env.example` entries.
- Validate local URLs and refuse non-loopback Hermes/PA-tool endpoints during local mode unless a later deployment configuration explicitly allows them.
- Use minimum-necessary context, local filtering, redacted logs, strict tool schemas, and no raw-audio persistence.
- Start with synthetic single-user data. Full two-user use waits for user-keyed records and automated cross-user isolation tests.
- Add typed authorization, exact-payload approval, idempotency, and audit receipts before any consequential tool is enabled.

### Deliberate non-choices for local development

The local stack does **not** use AWS Bedrock, NOVA's Flask/LangChain backend, PA1's Flask backend, PA2's Bedrock loop, Redis, PostgreSQL, Docker, Kubernetes, a public API Gateway, Cloudflare, Proxmox, or a locally hosted LLM. These would add duplicate authorities or infrastructure before the merged product behavior is proven.

FastAPI is deliberately not a required local service. It may be introduced later as a thin transport adapter after the MCP-first service contracts work and a direct HTTP consumer is identified.

### Dependency policy

- Reuse maintained Agent OS dependencies before adding alternatives.
- Add a dependency only when a milestone has a failing test that cannot be satisfied cleanly with the platform or existing stack.
- Pin Python through `pyproject.toml` and `uv.lock`; keep npm's lockfile authoritative for the web application.
- Do not copy dependency manifests from PA1, PA2, or NOVA.
- Run security audits before accepting new packages and document any exception with scope, mitigation, and removal criteria.

---

## 1. Scope decision

This plan is deliberately local-development-first. It replaces the immediate execution order in `PERSONAL_ASSISTANT_HERMES_AGENT_OS_MERGER_PLAN.md`, but it does not erase that longer-term architecture or deployment plan.

### Required now

- Run the merged assistant on the Mac at `http://127.0.0.1:3000`.
- Preserve Agent OS Dashboard as the primary web/PWA interface and structured-data authority.
- Use PA1 as the source for voice-first interaction, microphone behavior, speech output, concise J.A.R.V.I.S.-style responses, and voice-state UX.
- Use PA2 as the source for typed weather, geolocation, places, routes, and route-matrix capabilities.
- Use NOVA as the source for its proven browser push-to-talk implementation, auto-growing composer, restrained cosmic chat presentation, progressive response feedback, code presentation, expandable citations, copy controls, and selected concise personality rules.
- Use Hermes locally as the supporting agent runtime. Hermes is not a fourth product being merged; it is the shared runtime that supplies model access, tools, memory, skills, sessions, and later messaging/scheduling.
- Keep OpenAI Codex authentication as the preferred local model path. Keep OpenRouter optional until it is explicitly configured.
- Preserve working Agent OS user-facing behavior and security controls until the user approves an inventory decision.
- Use test data only until retention, multi-user isolation, and export behavior have passed local acceptance.

### Optional local enhancements after the required local release

- Wake-word activation while the Agent OS page is already open and the user has explicitly enabled listening.
- Local Whisper-class speech-to-text or local TTS through a narrow Python sidecar.
- Discord continuation, Spotify playback, morning briefings, and scheduled reminders.
- A second fully isolated local user/profile after the single-user flow is stable.

### Explicitly deferred

- Proxmox and `jarvis-vm`.
- VM sizing, reserved LAN IP, Debian, systemd, Docker Compose deployment, and GPU passthrough.
- Cloudflare Tunnel/Access, WARP, `jarvis.shadowcoder.org`, and public ingress.
- Restic, Backblaze B2, Uptime Kuma, production monitoring, and disaster recovery.
- Production migration and production data retention.
- Running large language models locally.

---

## 2. What “merge all four source assistants” means

The legacy applications will not be stacked together or kept running as independent assistants. Their valuable capabilities will be selectively moved behind one UI, one runtime path, and one set of contracts.

| Source | Role in the merged local product | Keep or rebuild | Do not carry forward |
|---|---|---|---|
| Agent OS Dashboard | Primary UI/PWA, settings, conversations, structured life data, security boundary, activity display, local persistence | Preserve and improve in the existing Next.js repository | A second competing dashboard or a second permanent agent loop |
| PA1 | Voice experience and product behavior | Push-to-talk, microphone states, transcript confirmation, TTS playback, interruption, concise J.A.R.V.I.S. tone, optional wake word later | Legacy Flask backend, legacy React client, Bard/provider experiments, blocking microphone loop, random SpeechT5 voice loading, generated audio files, or credentials |
| PA2 | Typed deterministic tools | Pydantic contracts and provider-neutral weather/geolocation/places/routes logic | AWS Bedrock orchestration loop, mandatory Redis, tracked `.env`, hard-coded credentials, or duplicate chat runtime |
| NOVA Chatbot | Proven browser-chat interaction and citation UX | Browser speech-recognition behavior, auto-growing composer, Enter/Shift+Enter behavior, visible microphone state, calm dark/cosmic first-run presentation, progressive response feedback, safe code presentation, expandable source context, copy control, and selected concise personality rules | Flask runtime, AWS Bedrock/LangChain orchestration, hard-coded API Gateway endpoint, global conversation arrays, hard-coded AWS profile/session IDs, credential logging, raw model HTML, hidden game, outdated dependency stack, or a competing React application |
| Hermes | Supporting local agent runtime | OpenAI-compatible API server, Codex OAuth, tools, memory, skills, capability status, and later gateway channels | Direct browser exposure, browser-held API key, or a second uncoordinated conversation authority during the first slice |

### Canonical local architecture

```text
Browser at 127.0.0.1:3000
        |
        v
Agent OS Dashboard - Next.js UI and same-origin API
        |
        | server-to-server, authenticated, loopback only
        v
Hermes API server - 127.0.0.1:8642
        |
        | MCP tools
        v
PA2-derived typed tool package
        |
        +-- Open-Meteo weather/geocoding
        +-- Google Places and Routes when configured

PA1 voice goals + NOVA-proven browser interaction
        |
        +-- microphone -> transcript -> existing Agent OS composer
        +-- final assistant text -> speech playback
        +-- safe citations/code/copy controls -> existing Agent OS messages
```

### Initial source-of-truth rule

For the first local vertical slice:

- Agent OS SQLite remains authoritative for dashboard conversations.
- Agent OS sends the bounded conversation context to Hermes through `POST /v1/chat/completions`.
- Hermes performs inference and tool orchestration but the browser never talks to Hermes directly.
- Do not dual-write the same conversation into two independent stores.
- Cross-channel Hermes session authority is a later local milestone. Before Discord or a second client is enabled, perform a dedicated session-mapping spike and choose exactly one durable authority.

This staged rule avoids making conversation migration a prerequisite for proving the local merged experience.

---

## 3. Current baseline observed on 2026-08-23

### Agent OS Dashboard

- Branch: `master` tracking `origin/master`.
- The working tree contains many modified and untracked files. Do not revert, overwrite, or bulk-format them.
- Node.js observed: `v26.0.0`; repository minimum is Node `>=22.13.0`.
- `npx tsc --noEmit` passed.
- `npm run build` passed and generated all expected routes.
- `npm test` currently has 105 passing tests and one failure:
  - `tests/claude-route.test.ts`
  - Expected HTTP `400`, received `403` for a leading-dash session handle.
- Existing capabilities include durable SQLite conversations, SSE events, cancellation, safe pre-output retry, authentication boundary, filesystem confinement, model selection, tools/MCP, memory vault, fitness, metrics, and media surfaces.

### PA1

- Branch: `master` tracking `origin/master`.
- Python compilation passes.
- The legacy React test command reports no tests and exits with code 1.
- Untracked generated `__pycache__` files exist and must not be migrated or committed.
- Voice behavior is useful as a product reference, but the legacy voice loop and SpeechT5 implementation are not production foundations.

### PA2

- Branch: `personal_assistant_v2` tracking its remote branch.
- Python compilation passes.
- `pytest` is unavailable in the selected system Python.
- No committed `pyproject.toml` or requirements manifest was found.
- The tracked `.env` is modified. Do not inspect, copy, print, or commit its values.
- Configuration currently makes Bedrock, Redis, and Google Maps mandatory at import time; this is one likely source of startup fragility.
- Typed schemas and the Open-Meteo, geolocation, Places, Routes, and route-matrix concepts are the parts to salvage.

### NOVA Chatbot

- Repository: `/Users/shadowcoder/Workspace/GitHubRepos/Projects/NOVA-Chatbot`; branch `master` tracking `origin/master`; working tree was clean during assessment.
- The configured GitHub repository is public.
- The React/TypeScript production build passes with warnings and the actual UI renders locally without browser console errors.
- The existing Jest suite executes zero tests because its stale Create React App/Axios setup fails during module parsing.
- The browser speech-recognition component is the strongest concrete push-to-talk reference among the legacy assistants.
- Useful interaction behavior includes an auto-growing textarea, Enter/Shift+Enter handling, microphone state, progressive response display, Prism code highlighting, expandable source context, copy controls, and a restrained dark/cosmic first-run screen.
- Do not reuse NOVA's Flask/AWS runtime. It has no authentication or durable user/session isolation, stores conversation state globally, uses hard-coded AWS profile and session identifiers, logs prompts/provider responses, runs Flask debug mode, and renders model-generated HTML through `dangerouslySetInnerHTML` without a robust sanitizer.
- `backend/aws_initialization.py` prints frozen AWS credentials when a valid profile exists. Never run that legacy backend with credentials until the print is removed.
- The hard-coded API Gateway endpoint still answers CORS preflight with HTTP 200, allows `POST`, and advertises `Access-Control-Allow-Origin: *`. Do not send prompts to it. Inspect or disable the deployed AWS resource separately before any reuse.
- NOVA's concise style rules may inform the approved assistant personality, but do not copy the “master” wording, cosmic ownership backstory, or provider-specific model parameters into ordinary user prompts.

### Hermes local environment

- Installed Hermes Agent: v0.20.0.
- OpenAI Codex authentication is logged in.
- Hermes doctor reports healthy core configuration and no active security advisory.
- Gateway is not currently running.
- Hermes supports an OpenAI-compatible API server on `127.0.0.1:8642` when enabled.
- OpenRouter is not configured.
- Docker is not installed on this Mac, so the local plan must not require Docker Compose.

---

## 4. Non-negotiable implementation rules

1. Follow strict RED-GREEN-REFACTOR for new behavior and bug fixes.
2. Never begin merger work from an unreviewed dirty working tree. Create a human-readable checkpoint without discarding current work.
3. Never read or copy legacy secret values. Use new local credentials and placeholder-only example files.
4. Never commit `.env`, Hermes auth state, SQLite development data, raw audio, generated speech, caches, or build output.
5. Preserve the current Agent OS authentication, same-origin, filesystem-root, request-validation, cancellation, and terminal-event controls.
6. Keep Agent OS route handlers thin. Put reusable TypeScript behavior in `lib/`.
7. Keep PA2-derived provider logic behind typed service interfaces independent of MCP or HTTP. Any future FastAPI adapter must remain thin and must not contain a general LLM orchestration loop.
8. Expose PA2-derived tools to Hermes through MCP rather than adding provider-specific logic to Hermes core.
9. Port NOVA behavior into maintained Agent OS components; do not import its Create React App, Flask, Bedrock, LangChain, API Gateway, dependency tree, or global state.
10. Never render NOVA/provider/model HTML with `dangerouslySetInnerHTML`. Use Agent OS's safe Markdown/component pipeline, sanitize links and citations, and treat retrieved text as untrusted data.
11. Browser microphone access must be explicit and visibly indicated. No passive background recording in the required local release.
12. Raw audio defaults to immediate deletion after transcription and must not enter conversation persistence.
13. Consequential actions remain unavailable in the required local release. Weather, geocoding, places, and routes are read-only.
14. Do not claim multi-user support until automated tests prove strict separation of conversations, memory, settings, tools, and approvals.
15. Do not edit generated files or `CHANGELOG.md`, and do not add AI attribution to commits.
16. At the end of every milestone, run the focused tests first, then the full Agent OS tests, TypeScript check, build, and relevant Python checks.

---

# Local implementation milestones

## Milestone 0 - Protect the current work and establish a clean baseline

**Goal:** Make subsequent changes reviewable without losing the current Agent OS work.

### Tasks

1. Review `git status --short --branch` in all four source repositories.
2. In Agent OS, identify which current changes belong to the active v3/v4 work and create a checkpoint branch or commit only after review. Do not revert unrelated changes.
3. Fix the existing `tests/claude-route.test.ts` failure using TDD:
   - Determine whether `400` or `403` is the intended public contract.
   - Write/adjust the narrow behavior test first.
   - Fix the validation order or the test expectation based on the security contract.
   - Run the focused test and full suite.
4. Add or verify ignore rules for Python bytecode, raw audio, generated speech, local databases, and local environment files. Do not delete tracked legacy files without a separate reviewed security change.
5. Create a clean local-only environment template in Agent OS. It may name variables but must contain no usable credentials.
6. Capture the installed and registry versions before changing dependencies. Save the output in implementation notes, not generated source files.
7. Upgrade the local baseline using only stable releases and one reviewable compatibility step at a time:
   - Add a project runtime file such as `.node-version` and move the project to Node.js `24.19.0` LTS. Update `package.json` engines only after tests and build pass under Node 24.
   - Upgrade Next.js to `16.3.2` and React/React DOM to `19.2.8` using the official stable migration path. Run focused route/rendering tests, the full suite, typecheck, and build before continuing.
   - Upgrade TypeScript to `7.0.2` separately so compiler errors are not mixed with the Next.js migration.
   - Apply stable patch upgrades for Highlight.js and Vitest, then add the audited stable Playwright/axe versions when E2E work begins.
   - Update Hermes from `0.20.0` to the audited stable `0.20.5` through the supported Hermes update path, then re-run doctor, authentication, API-server, gateway, and MCP checks before enabling the Agent OS adapter.
   - Create the PA-tools environment with Python `3.14.7` and only the audited final direct packages required by the MCP-first implementation. Do not add FastAPI or configure/run Uvicorn as an application service. Python MCP `2.0.0` currently resolves Uvicorn transitively for its optional HTTP-capable transport stack; this does not make Uvicorn a required process, listener, or direct project dependency. If `uv sync`, imports, static checks, or tests reveal a verified Python 3.14 incompatibility, use Python `3.13.15` temporarily and record the exact blocker and recheck condition.
   - Reject any lockfile resolution containing prerelease identifiers unless the user explicitly approves a documented exception.
8. Record baseline commands, selected versions, upgrade results, and failures in this plan's implementation notes or a dedicated local runbook.

### Verification

```bash
npm test
npx tsc --noEmit
npm run build
git diff --check
```

PA1, PA2, and NOVA baseline checks are informational at this stage; do not spend time repairing their obsolete application shells.

### Exit gate

- Current Agent OS work is protected.
- Full Agent OS tests, typecheck, and build pass.
- The project runs on the audited stable/LTS runtime baseline, with lockfiles containing no unapproved prerelease packages.
- Any compatibility fallback is documented with an exact reason and a future recheck condition rather than silently using an old version.
- No credential or generated artifact is staged.
- The user can still run and inspect the pre-merger Agent OS behavior.

---

## Milestone 1 - Inventory and approve what survives

**Goal:** Prevent accidental regression and turn the four source repositories into a finite capability list.

### Deliverable

Create:

```text
plan/merger-plan/LOCAL_MERGER_FEATURE_INVENTORY.md
```

For every user-facing capability and security control, assign one of:

- **Keep** - preserve behavior and test it before changing the runtime.
- **Replace** - provide a named replacement and parity acceptance test.
- **Improve** - preserve the purpose while changing implementation or UX.
- **Remove** - remove only after the user approves the reason.

### Minimum inventory coverage

**Agent OS:** dashboard/navigation, chat, streaming activity, session create/resume/search/export/import, compaction, model picker, settings, brain/vault, MCP, tools, web grounding, gallery, metrics, fitness, login, same-origin checks, filesystem roots, cancellation, retry, and error states.

**PA1:** wake phrase, listening indicator, speech capture, transcript display, concise assistant voice, TTS playback, interruption, error prompts, and legacy visual references.

**PA2:** tool-server readiness/capability status, current/hourly/daily weather, city geolocation, Places search, route calculation, route matrix, travel/arrival/departure logic, cache behavior, typed schemas, provider errors, and its former health endpoint as a deferred HTTP transport reference.

**NOVA:** first-run chat presentation, auto-growing composer, Enter/Shift+Enter behavior, browser push-to-talk, visible microphone state, progressive response feedback, code highlighting, expandable citations/source context, copy control, feedback buttons, loading/degraded states, advanced model controls, concise personality rules, and every security flaw listed in the NOVA baseline so none is accidentally ported.

### Exit gate

- The inventory is presented to the user in manageable sections.
- No working Agent OS behavior is removed before approval.
- Each PA1, PA2, and NOVA capability has a destination, replacement, or explicit deferral.

---

## Milestone 2 - Prove one Hermes-backed text-chat vertical slice

**Goal:** Make the existing Agent OS chat UI stream one real response from local Hermes while preserving the legacy path for rollback.

### Local Hermes setup

Use the official Hermes API-server path rather than spawning `hermes chat` per request.

In `~/.hermes/.env`, enable the loopback API server with a new local-only bearer key:

```text
API_SERVER_ENABLED=true
API_SERVER_KEY=<new-local-secret>
```

Do not enable CORS because the browser must call Agent OS, not Hermes. Start Hermes with:

```bash
hermes gateway
```

Expected local endpoint:

```text
http://127.0.0.1:8642/v1/chat/completions
```

### Planned Agent OS files

Create:

- `lib/hermes-contracts.ts`
- `lib/hermes-client.ts`
- `lib/hermes-events.ts`
- `tests/hermes-contracts.test.ts`
- `tests/hermes-client.test.ts`
- `tests/hermes-events.test.ts`

Modify:

- `app/api/agent/route.ts`
- `lib/api-contracts.ts`
- `lib/agent-events.ts`
- `lib/system-map.ts`
- `components/ModelPicker.tsx`
- `components/CapabilitiesPanel.tsx`
- `.env.example`

### TDD sequence

1. Add a failing test for a server-only Hermes configuration resolver.
2. Implement bounded loopback URL validation. Refuse non-loopback Hermes URLs in local mode unless a later explicit deployment configuration is approved.
3. Add failing fixtures for standard Chat Completions SSE chunks, `hermes.tool.progress`, provider errors, malformed frames, and `[DONE]`.
4. Normalize those events into the existing `AgentEvent` contract.
5. Add a failing cancellation test and propagate the browser abort signal through Next.js to Hermes.
6. Add a failing terminal-event test. Every run must end exactly once as complete, aborted, timeout, or error.
7. Add a failing secret-redaction test proving `API_SERVER_KEY`, auth headers, provider credentials, and raw Hermes errors cannot reach the browser.
8. Add a server-side runtime switch:

   ```text
   AGENT_RUNTIME=legacy|hermes
   ```

9. Keep `legacy` as the default until real parity passes, then switch local development to `hermes`.
10. Send the bounded Agent OS conversation context to Hermes's stateless Chat Completions endpoint. Do not introduce dual-write.
11. Show honest runtime/provider status in the existing UI.

### Real-path verification

- Start `hermes gateway`.
- Start `npm run dev`.
- Send a prompt from the actual Agent OS browser UI.
- Verify streamed text, tool activity, cancellation, one terminal event, and durable Agent OS persistence after refresh.
- Stop Hermes and verify the UI shows a clear unavailable state rather than hanging.

### Exit gate

- Agent OS streams a real Codex-authenticated Hermes response.
- Cancellation reaches Hermes.
- Refresh preserves the completed or stopped message.
- No Hermes secret reaches browser JavaScript or an API response.
- The legacy agent runtime remains one-variable rollback.

---

## Milestone 3 - Extract PA2 into typed local tools

**Goal:** Recover PA2's useful deterministic integrations without preserving its Bedrock agent loop or mandatory infrastructure.

### Target package

Create a new Python package inside the Agent OS integration repository:

```text
backend/
├── pyproject.toml
├── uv.lock
├── .env.example
├── app/
│   ├── config.py
│   ├── capabilities.py
│   ├── domain/location.py
│   ├── domain/weather.py
│   ├── integrations/open_meteo.py
│   ├── integrations/google_maps.py
│   ├── services/weather.py
│   ├── services/places.py
│   ├── services/routes.py
│   └── mcp_server.py
└── tests/
    ├── unit/
    ├── contract/
    ├── integration/
    └── security/
```

### Rules for the extraction

- Reimplement from PA2 behavior and schemas rather than copying the repository wholesale.
- Remove all Bedrock model/orchestration dependencies.
- Make Google Maps optional. The MCP server, capability status, and weather tools must boot without a Maps key.
- Remove mandatory Redis. Use no cache or a bounded in-process TTL cache for the first local release.
- Use explicit HTTP timeouts and bounded retries.
- Reject unknown fields on sensitive or location-bearing inputs.
- Never log precise coordinates, full addresses, API keys, or provider response bodies containing personal data.
- Resolve a business name through Places before routing; never treat an ambiguous business name as a guaranteed street address.
- Keep provider clients replaceable behind service interfaces.

### TDD order - vertical slices, not a bulk port

#### Slice A - MCP startup, capability status, and configuration

1. Failing test: the Python package imports and the MCP server initializes over stdio with no Bedrock, Redis, Google Maps, or FastAPI dependency and without starting Uvicorn. A transitive Uvicorn installation from Python MCP is acceptable only while it remains unused by the required stdio path.
2. Implement the minimal stdio MCP server and a typed internal capability-status function.
3. Failing test: MCP tool discovery lists only the intended available tools and exposes no secret-bearing configuration.
4. Failing test: missing Maps key reports that Maps tools are unavailable without preventing weather tools from loading or exposing secrets.

#### Slice B - weather

1. Failing contract test for typed current weather.
2. Implement Open-Meteo current weather.
3. Repeat for hourly and daily forecasts.
4. Compare with `lib/weather.ts`; retain one canonical tool path and avoid duplicate model-visible weather tools.

#### Slice C - geolocation and places

1. Failing tests for city resolution, no-result behavior, ambiguity, timeout, and redacted errors.
2. Implement provider-neutral geolocation.
3. Add Google Places only when a new local key is configured.

#### Slice D - routes and departure calculations

1. Failing tests for address destination, business-name-to-place resolution, current origin, arrival time, leave-by calculation, units, and provider failure.
2. Implement routes and route matrix with minimal field masks.
3. Return an informational route summary and tappable Maps link, not fabricated turn-by-turn instructions.

### Hermes tool exposure

Expose the same service functions through a narrow stdio MCP server. Register it locally with Hermes using the installed CLI shape:

```bash
hermes mcp add pa-tools \
  --command uv \
  --args --directory /Users/shadowcoder/Workspace/GitHubRepos/Projects/agent-os-dashboard/backend run python -m app.mcp_server
```

Do not place secrets on the command line. The Python package reads its local uncommitted environment file or injected secret environment.

### Deferred FastAPI upgrade seam

Do not add FastAPI, add Uvicorn as a direct project dependency, or run an HTTP listener during the required MCP-first local release. Python MCP `2.0.0` may install Uvicorn transitively, but the required path remains stdio and starts no Uvicorn process or port. Keep `domain/`, `integrations/`, and `services/` independent of transport so a future HTTP adapter can call the same tested functions.

Add FastAPI only when a named client needs direct HTTP access that Hermes/MCP cannot provide cleanly. At that phase:

1. Write HTTP contract tests before adding the framework dependency.
2. Add thin files such as `app/main.py` and `app/api/v1/{health,weather,places,routes}.py`.
3. Keep provider calls and business rules in the existing service layer.
4. Bind Uvicorn to loopback in local development and add authentication before any non-loopback deployment.
5. Prove MCP and HTTP return equivalent domain results without duplicating implementation.

### Verification

```bash
cd backend
uv sync --locked
uv run pytest
uv run ruff check .
uv run mypy app
hermes mcp test pa-tools
```

Then ask through Agent OS:

- “What is the weather in Austin right now?”
- “Will it rain this afternoon?”
- “How long will it take to get to [test destination]?”
- “When should I leave to arrive by [test time]?”

### Exit gate

- The PA2-derived MCP server and weather tools run over stdio without FastAPI, a Uvicorn process/listener, Bedrock, Redis, Docker, or Google Maps. A dormant transitive Uvicorn package from Python MCP does not change the process topology.
- Maps capabilities degrade honestly when unconfigured.
- With a new local Maps key, Places and route tests pass on real requests.
- Hermes discovers only the intended typed PA tools.
- Tool results appear in the Agent OS activity stream and final response.

---

## Milestone 4 - Merge PA1 voice goals and NOVA's proven chat interaction into Agent OS

**Goal:** Make the merged assistant usable by voice and preserve NOVA's strongest chat interactions without reviving either legacy backend or replacing Agent OS as the application shell.

### Explicit source ownership

- **PA1 owns the voice product intent:** spoken assistant behavior, TTS goals, interruption, concise J.A.R.V.I.S.-style interaction, and optional wake word later.
- **NOVA owns the strongest proven browser reference:** `react-speech-recognition` push-to-talk behavior, microphone/listening feedback, auto-growing composer, Enter/Shift+Enter behavior, progressive response presentation, code highlighting, citations/source expansion, and copy control.
- **Agent OS owns the implementation:** composer, message rendering, activity stream, conversation persistence, accessibility, settings, safe Markdown, and security boundaries.
- **Hermes owns real streamed generation:** do not recreate NOVA's synthetic character-by-character delay after the full response has arrived.

### Selected NOVA personality behavior

Fold these useful behavior rules into the approved assistant personality source rather than adding a second system prompt:

- Be clear, concise, informative, and natural by default.
- Use simple language unless technical precision requires specialist terms.
- Adapt explanations to the user's apparent familiarity and avoid unnecessary introductions or repeated backstory.
- Do not narrate fake physical actions or internal states.
- Never claim unavailable abilities or invent facts; state uncertainty honestly.
- Prioritize safety and the user's actual request.

Explicitly reject NOVA's “master” form of address, forced self-naming, fictional owner relationship, and unsolicited cosmic backstory. Personality ownership remains in the project's approved global personality configuration, not hard-coded separately into the browser or PA tools.

### Required first voice release

- Push-to-talk button in the Agent OS composer.
- Clear states: idle, requesting permission, listening, processing, speaking, stopped, and error.
- Visible transcript before or as it is submitted.
- Transcript goes through the exact same chat/session path as typed text.
- TTS reads only final assistant prose, not tool JSON, URLs, approval details, or hidden metadata.
- Stop button cancels recording, model generation, and speech playback.
- Raw audio is not persisted after transcription.
- Voice output uses the approved concise J.A.R.V.I.S.-style tone without pretending to be the fictional character.

### Required NOVA-derived interaction release

- Preserve or improve an auto-growing composer with Enter to send and Shift+Enter for a newline.
- Add a clearly named push-to-talk control with visible and non-color-only states for permission, listening, processing, speaking, stopped, unavailable, and error.
- Preserve NOVA's calm, restrained dark/cosmic character only through compatible Agent OS design tokens and empty-state details. Do not transplant the NOVA page or add a competing theme system.
- Render actual Hermes SSE output progressively. Respect reduced-motion preferences and never delay an already-complete response merely to simulate typing.
- Preserve safe syntax-highlighted code blocks with keyboard-operable copy controls and honest copy-success feedback.
- Add an expandable citation/source component only when a typed tool or retrieval result supplies real provenance. Each citation must have a safe label, sanitized URL or local source identifier, and no fabricated source text.
- Keep thumbs up/down feedback deferred unless a concrete local storage and review purpose is defined. Decorative feedback that goes nowhere is not part of the required release.
- Keep Temperature, Top P, and Top K out of the ordinary composer. If retained at all, expose them only as advanced provider-aware settings with validated ranges and clear unsupported states.
- Do not port NOVA's rocket/footer branding or hidden asteroid game into the required local release.

### Planned files

Create:

- `lib/voice-contracts.ts`
- `lib/voice-policy.ts`
- `lib/citation-contracts.ts`
- `components/VoiceControls.tsx`
- `components/MessageCitations.tsx`
- `tests/voice-contracts.test.ts`
- `tests/voice-policy.test.ts`
- `tests/voice-ui.test.tsx` or the repository's compatible component-test form
- `tests/message-citations.test.tsx` or the repository's compatible component-test form

Modify:

- The current chat composer/workspace component selected by the inventory.
- `components/SessionView.tsx` only if voice state belongs there.
- The current Markdown/code message renderer selected by the inventory.
- `app/globals.css` for accessible microphone and playback states.
- Settings UI for voice enablement, voice choice, rate, and auto-speak.

### Implementation order

1. Write failing composer tests for auto-growth, Enter to send, Shift+Enter for newline, empty submission, IME composition, and disabled/busy states.
2. Preserve the existing Agent OS composer behavior and add only NOVA-derived behavior that improves it.
3. Define provider-neutral `SpeechInput` and `SpeechOutput` interfaces in tests.
4. Start with browser-supported speech APIs where available; use NOVA as behavior reference, but capability-detect and show unavailable states.
5. Keep a typed fallback: users can always inspect, edit, or replace the transcript before submission.
6. Add TTS only after push-to-talk submits reliably.
7. Add barge-in: new microphone activation stops current speech before recording.
8. Write failing citation tests for zero sources, valid web sources, local source labels, unsafe URLs, duplicate sources, long snippets, keyboard expansion, and screen-reader names.
9. Implement citations through safe React components. Never port NOVA's backend `markdown.markdown(...)` plus frontend `dangerouslySetInnerHTML` path.
10. Verify code blocks, copy feedback, genuine streamed rendering, and reduced-motion behavior.
11. Test denied permission, no microphone, no speech support, empty transcript, repeated clicks, cancellation, provider failure, and page refresh.
12. Perform real browser QA in Brave first and Safari second.

### Optional later voice work

Only after push-to-talk passes:

- Wake word while the page is open and explicitly listening.
- Local STT/TTS sidecar if browser APIs are insufficient or too cloud-dependent.
- Never use a voiceprint as authentication.

### Exit gate

- A spoken question produces the same durable conversation as a typed question.
- The answer can be spoken and interrupted.
- The UI always makes microphone and playback state visible.
- No raw audio is found in SQLite, logs, exports, or the repository.
- Typed chat remains fully usable when voice is unavailable.
- Auto-growing input and keyboard submission work without regressing accessibility or mobile layout.
- Real citations are expandable, keyboard accessible, safely rendered, and never invented.
- Streamed output, code highlighting, and copy controls work without raw HTML injection.
- Agent OS remains the only product shell; no NOVA frontend or backend process is required.

---

## Milestone 5 - Preserve data, safety, and user boundaries locally

**Goal:** Make the merged local build safe enough for realistic testing without pretending it is production-ready.

### Data-minimization policy

Before every provider request, include only the minimum data needed for the current authorized request. Never send:

- secrets, credentials, tokens, cookies, or environment files;
- another user's data;
- complete databases or unrestricted vault contents;
- unrelated conversations, contacts, messages, health notes, location, or Home Assistant state;
- raw audio when a transcript is sufficient.

Prefer selected excerpts, summaries, coarse location, and redaction. Precise location is allowed only for a route/nearby-place request that needs it.

### Local single-user acceptance first

- Keep development authentication optional only for synthetic single-user data.
- Confirm sessions, memory, workout data, settings, and tool logs survive refresh/restart.
- Verify export/import before using real non-disposable data.

### Two-user isolation spike before claiming multi-user support

1. Add a user identity key to every durable Agent OS record that can contain personal data.
2. Write failing cross-user tests before schema changes.
3. Prove user A cannot list, retrieve, search, mutate, export, or inject user B's records.
4. Decide how Hermes isolation will work before enabling a second real account:
   - recommended direction: separate Hermes profile/state per user, with server-side profile routing and no browser-chosen profile identifier;
   - rejected direction: one shared Hermes memory/profile with prompts asking the model not to reveal another user's data.
5. Use synthetic Alice/Bob fixtures until isolation passes.
6. Do not add family/shared-device behavior until account isolation works first.

### Consequential actions

The required local release exposes read-only information tools only. Before adding messaging, calendar writes, Spotify playback, Home Assistant control, deletion, or public posting:

- define typed action classes;
- add authorization and exact-payload approval;
- use idempotency keys;
- store a redacted audit receipt;
- test replay, substitution, cancellation, timeout, and retry behavior.

### Exit gate

- Real personal data is not introduced until export and restart persistence pass.
- Multi-user is labeled unavailable until isolation tests pass.
- Read-only tool requests need no approval.
- No consequential integration is enabled through a broad tool permission.

---

## Milestone 6 - Local acceptance release

**Goal:** Produce one repeatable local startup and prove the merged product, not just individual modules.

### Local startup target

Until a safe process manager script is implemented, use two terminals. Hermes starts and supervises the registered PA-tools MCP subprocess when it is needed:

```bash
# Terminal 1 - Hermes API runtime
hermes gateway

# Terminal 2 - Agent OS
cd /Users/shadowcoder/Workspace/GitHubRepos/Projects/agent-os-dashboard
npm run dev
```

After those paths are stable, add a repository-owned local dev command such as `npm run dev:stack` that:

- starts only loopback services;
- exits all child processes when stopped;
- reports readiness rather than sleeping blindly;
- verifies that Hermes can initialize the PA-tools MCP server instead of starting a separate Uvicorn process;
- never prints credentials;
- does not require Docker;
- does not modify the user's global Hermes configuration unexpectedly.

### Required end-to-end scenarios

1. **Typed conversation**
   - Start in Agent OS, receive streamed Hermes response, refresh, and continue.
2. **Cancellation**
   - Stop during generation and verify UI, persistence, and runtime agree on the terminal state.
3. **Weather**
   - Ask current and hourly weather and see a typed PA2-derived tool call.
4. **Route**
   - With Maps configured, resolve a place, calculate travel time, and calculate a leave time.
5. **Voice**
   - Speak a prompt, verify/edit the transcript, submit it, hear the final answer, and interrupt playback.
6. **NOVA-derived message interaction**
   - Use the auto-growing composer and keyboard controls, receive genuine streamed output, copy a code block, and expand a real citation using keyboard-only navigation.
   - Verify an unsafe citation URL and model-supplied HTML are rendered inert rather than executed.
7. **Degraded services**
   - Stop PA tools, stop Hermes, remove optional Maps configuration, and deny microphone permission one at a time. The UI remains usable and honest.
8. **Persistence**
   - Restart local services and confirm acknowledged conversations remain.
9. **Privacy**
   - Inspect browser network traffic, server logs, SQLite, and exports for secrets, auth headers, and raw audio.
10. **Responsive/accessibility QA**
   - Test Brave desktop, Safari fallback, narrow phone viewport, keyboard-only use, visible focus, reduced motion, and screen-reader labels.

### Release checks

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

Run actual browser E2E smoke tests after the automated checks. Unit mocks are not sufficient for microphone, SSE, cancellation, Hermes, MCP, or provider behavior.

### Definition of locally stood up

The local merger is complete when:

- Agent OS is the only primary user interface.
- Agent OS can stream and persist a real Hermes-backed conversation.
- PA2-derived weather and route tools are discoverable and usable through Hermes.
- The required stack uses only two user-started processes, with Hermes supervising the PA-tools MCP child; FastAPI, Uvicorn, and port `8000` are not required.
- PA1 voice goals and NOVA-derived browser push-to-talk/spoken-response behavior work in the same conversation.
- NOVA-derived composer, safe code/copy, genuine progressive response, and expandable citation behavior work inside Agent OS.
- Existing approved Agent OS behavior has not regressed.
- All required checks pass.
- The system starts from documented commands on the Mac without Proxmox, Docker, Cloudflare, Restic, or B2.
- The user has tried the workflows and says the behavior is ready for deployment planning.

---

## 5. Local workflow priority after the merger foundation

Do not implement these simultaneously. Add one vertical workflow at a time after Milestone 6:

1. Continuous conversation in Agent OS across desktop and phone-sized browser layouts.
2. Morning briefing on demand, using weather and existing structured Agent OS data.
3. Route and departure assistance.
4. Spotify playback on an explicitly selected device.
5. Discord continuation and scheduled 7:00 AM delivery.

Each workflow must have its own failing acceptance test, real-path verification, and rollback boundary.

---

## 6. Stop conditions

Pause implementation and resolve the issue before continuing if:

- current uncommitted Agent OS work cannot be safely checkpointed;
- a credential appears in a diff, log, test fixture, plan, or generated artifact;
- Hermes requires browser-direct access or exposes its bearer key to client JavaScript;
- conversation writes occur in both Agent OS and Hermes without an explicit authority/mapping decision;
- a PA2 tool requires Bedrock or Redis merely to boot;
- FastAPI/Uvicorn becomes a required local process before a named direct HTTP consumer and contract test justify it;
- implementation attempts to invoke, depend on, or migrate NOVA's public API Gateway endpoint or legacy AWS resources;
- NOVA's credential-printing, raw HTML rendering, hard-coded AWS profile/session IDs, global conversation state, or unauthenticated Flask routes appear in new code;
- a voice implementation records continuously without a visible opt-in state;
- an integration can perform consequential actions without exact authorization and approval;
- multi-user tests reveal any cross-user data access;
- the local stack becomes dependent on Proxmox, Cloudflare, Docker, or production backups.

---

## 7. Deferred deployment handoff

Only after the local definition of done is met should a separate deployment plan resume. That future plan may use the retained `jarvis-vm` recommendations, but it must size CPU, RAM, disk, services, database, and backups from measured local usage rather than guesses.

The local merger must not be delayed by that future work.

---

## Sources

[1] https://nodejs.org/en/about/previous-releases — Node.js Releases
[2] https://www.python.org/downloads — Python Downloads
[3] https://registry.npmjs.org/-/package/next/dist-tags — npm Next.js distribution tags
[4] https://registry.npmjs.org/-/package/react/dist-tags — npm React distribution tags
[5] https://registry.npmjs.org/-/package/typescript/dist-tags — npm TypeScript distribution tags
[6] https://pypi.org/pypi/fastapi/json — PyPI FastAPI metadata
[7] https://github.com/NousResearch/hermes-agent/releases/tag/v2026.8.19 — Hermes Agent v0.20.5 release
