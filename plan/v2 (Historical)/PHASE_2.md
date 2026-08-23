# Phase 2 — One canonical agent runtime

## Goal

Remove competing truths about model execution while preserving the separate Claude-subscription transport. Generic cloud, direct-Anthropic, and local sessions execute only through `/api/agent`.

## Shipped boundaries

- [x] `/api/agent` owns auto-routing and pre-output escalation.
- [x] Manual model choices never silently escalate.
- [x] Escalation stops after text emission or a tool call, preventing duplicated effects.
- [x] `lib/agent-events.ts` defines the discriminated SSE event union, encoder, decoder, and Claude CLI normalizer.
- [x] Generic and Claude-subscription chat surfaces consume the shared decoder and event contract.
- [x] Both chat surfaces expose a Stop control and preserve partial text when available.
- [x] Browser cancellation propagates to AI-SDK provider calls and the Claude subprocess.
- [x] Classifier, AI-SDK provider, Claude stream, Claude one-shot, and image calls have deadlines.
- [x] Public JSON mutation payloads use strict Zod schemas and consistent malformed-JSON errors.
- [x] The legacy `/api/chat` route and its plain-completion helpers are removed.
- [x] The unused `agent-driver` routing role is removed.

## Event contract

The canonical stream uses `model`, `capabilities`, `retry`, `text`, `tool-call`, `tool-result`, `result`, `fatal`, and `done` events. `done.reason` distinguishes complete, aborted, and failed runs; fatal errors carry machine-readable abort/timeout/provider codes.

## Timeout policy

- Classifier: `AGENT_CLASSIFIER_TIMEOUT_MS`, default 15 seconds.
- AI-SDK provider run: `AGENT_PROVIDER_TIMEOUT_MS`, default 120 seconds.
- Tool and MCP requests: 30 seconds; user/provider cancellation is forwarded into their underlying fetch, model, transport, or SDK request.
- Claude CLI: 180 seconds.
- Image generation: 180 seconds.

## Acceptance evidence

- Contract, malformed-frame, request-schema, cancellation, timeout, escalation, and consolidation tests.
- Existing authentication, origin, filesystem, MCP-redaction, and Claude-argument tests remain green.
- Browser checks cover Stop behavior on both generic and Claude-subscription sessions.
- Required release checks: `npm test`, `npx tsc --noEmit`, `npm run build`, dependency audit, and `git diff --check`.