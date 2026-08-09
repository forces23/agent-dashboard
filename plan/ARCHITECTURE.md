# Architecture — runtime strategy

> Companion to [ROADMAP.md](./ROADMAP.md). Records *where server-side work runs* and,
> specifically, the decision on whether to add a dedicated (e.g. FastAPI) backend.

## Decision (TL;DR)

**Stay single-runtime — Next.js (Node).** Next.js API routes are the backend-for-frontend
(BFF) for everything request-scoped and UI-coupled. Do **not** add a second backend service
yet. Introduce a **narrow Python sidecar (FastAPI)** only at **Phase 10**, and only for **local
ML** (voice STT/TTS, camera/vision, optionally local embeddings). Never migrate the agent/MCP
core to Python.

> Phase numbering note: this doc originally said "Phase 3", written when voice/vision were one
> phase. Under the re-cut roadmap, **voice in/out are Phases 3–4 and need no sidecar at all** —
> browser speech recognition runs client-side. The sidecar is **Phase 10**, and only if browser
> voice proves too limited or too public. Cloud vision (Phase 9) doesn't need it either.

## Why the core must stay Node

The heart of the app is TypeScript-locked by its own foundations, and this is a feature,
not a limitation:

- Agent loop — Vercel AI SDK (`ai@7`, `@ai-sdk/*`)
- Tools/registry — `@modelcontextprotocol/sdk` (MCP), skills, subagents (`lib/tools.ts`)
- Brain — `lib/brain.ts`; vault, metrics, settings, model lists
- `claude` CLI spawn — Node `child_process` (`app/api/claude`)

A separate FastAPI service **cannot host any of this** without rewriting to Python's less
mature MCP/LLM equivalents. So FastAPI could only ever be a **sidecar**, never "the
backend." Next.js API routes aren't a fallback we settle for — for this stack they're the
correct backend: SDK-native, same-origin SSE streaming, and shared TypeScript types with
the UI.

## The real axis

The question is **not** "Next backend vs FastAPI backend." It's: *is a unit of work
request-scoped Node I/O, or is it long-running/background, or Python-ecosystem ML?*

| Need | Phase | Home |
| --- | --- | --- |
| Chat streaming (SSE), agent/tool loop, MCP, brain, skills | 1 ✅ | **Next (Node)** — SDK-native |
| Vault reads, brain index, settings, metrics, model lists | 1 ✅ | **Next** — request-scoped, shares TS types |
| `claude` CLI spawn | ✅ | **Next** — `child_process` |
| Web search + fetch + feeds + cache | 2 ✅ | **Next** — `fetch` + parse; Node is fine |
| Image/video gen **jobs** (async, polling, approval) | 6 | **Worker** (Node *or* Python) — a queue, not a route |
| **Browser** voice in/out (Web Speech API) | 3, 4 | **Client-side** — no server work at all |
| Realtime turn loop: STT/TTS proxy + orchestration | 5 | **Next (Node)** — request-scoped proxy; keys stay server-side |
| Always-on daemon: weather, indoor temp, reminders, weekly review | 13 | **Background worker** (separate process; Node or Python) |
| **Local** voice STT/TTS (Whisper, Piper/Kokoro) | 10 | **Python sidecar (FastAPI)** ✅ |
| **Local** camera/vision processing | 10 | **Python sidecar** ✅ |
| **Local** embeddings (if vault crosses ~500–800 notes) | 1 scale-later | **Python sidecar** (or call `ollama` from Node) |

Everything through Phase 2 stays comfortably in Next. Python only earns its place where its
libraries genuinely beat Node: local ML.

## Cost of adding a second backend prematurely

- Two languages, two dependency ecosystems, two deploy targets.
- CORS + auth between the services.
- Loss of shared TypeScript types across the boundary (hand-maintained contracts).
- An extra network hop in already-working SSE streaming.

None of this is repaid by any Phase 1–2 need.

## The trigger, and the seam

Add the sidecar when **browser voice (Phases 3–4) has shipped** *and* you want it
**local/private** — the cost-conscious, homelab-hosted default, and the reason the voice code
hides its provider behind a seam. Then stand up a small **FastAPI ML sidecar**
that Next.js calls over HTTP, with a tight surface:

- `POST /stt` — speech → text (Whisper)
- `POST /tts` — text → speech (Piper / Kokoro)
- `POST /vision` — describe / classify an image
- `POST /embed` — optional, if local embeddings land

Next.js stays the orchestrator; the sidecar is a focused, stateless ML worker. Scope it to
that surface — resist the urge to move orchestration into it.

## Not to be conflated

The **always-on daemon** (Phase 13) is a *background-worker* need, **not** a FastAPI need.
It can be Node (`node-cron` / a worker process) or Python — choose by what it integrates
with (Home Assistant / MQTT for indoor temp may nudge Python; a weather + reminder loop is
trivial in Node). "Something must run continuously" ≠ "I need FastAPI."

## Review triggers

Revisit this decision if any of these become true:
- You want **local** voice/vision/embeddings → add the FastAPI sidecar (Phase 10).
- A CPU-bound task starts blocking Node's event loop → move that task to a worker.
- The background daemon integrates heavily with a Python-only ecosystem → let the worker be Python.

Absent those, one runtime (Node) is the lower-complexity, correct choice.
