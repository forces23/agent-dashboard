# Roadmap — from "Agent OS" to a personal Jarvis with a shared brain

## Context

The original `CLAUDE.md` framed this as a literal "five-layer Agent OS." The real
goal is different and clearer: **one beautiful command center over all your
models/subscriptions/APIs, sharing one connected memory, that grows from a chat
box into a proactive personal assistant.** Not infra ops — a *Jarvis* for coding,
learning, finances, planning, and everyday life.

The key realization: the **brain and the cost-router already exist and are real**,
not stubs. So this is not a rebuild — it's adding *senses, hands, and a coach
layer* onto a working core, one capability at a time (no speculative overbuild —
that guardrail stays).

### What already works (verified in code)
- Multi-provider chat workspace (OpenRouter + local Ollama + Claude subscription) — `app/workspace`, `components/SessionView.tsx`
- **The cost brain**: cheap model classifies each prompt → routes to the right backend → escalates only on failure. "Capital of Kenya" → cheap; coding → strong is *already the design* — `lib/router.ts`, `config/routing.yaml`
- **Unified tool runtime**: every model shares the same MCP servers + skills + subagents — `lib/agent.ts`, `lib/tools.ts`, `/api/agent`
- **Shared memory vault** injected into every chat — `lib/vault.ts` (but naive: dumps whole folders, **no link graph, no relevance recall**)
- Live spend metrics + `$25` ceiling (429 past it) — `lib/costlog.ts`, `app/metrics`
- Animated BrainGraph system map + "ops-room" dark theme — `components/BrainGraph.tsx`, `app/globals.css`

### What's missing for the Jarvis vision
Linked/recallable memory · voice I/O · camera vision · web/news grounding ·
image/video gen · schedule + goals ("build a better me") · real-time senses
(weather/temp) · computer control · futuristic animated polish.

---

## Primary runtime — OpenRouter first

**OpenRouter is the heart of the assistant** — the main API the chat is built on, via
the AI-SDK agent runtime (`/api/agent`, `lib/agent.ts`). It's where the brain,
grounding, skills, subagents, and MCP tools converge for *any* model, and where
cost-routing picks the cheapest capable model per task. New sessions already default to
**Auto** (router → OpenRouter), so this is the default path, not a special mode.

The **Claude Pro terminal integration** (the `claude` CLI via `/api/claude`,
`components/ClaudeChat.tsx`) is **kept, not primary**. It remains available as a
secondary path and may be expanded later, but every roadmap capability is built on the
shared OpenRouter runtime so all models benefit — not just one backend. Practical
consequence: features land in `/api/agent` first; the subscription path is protected
from breaking (e.g. Phase 2 deliberately avoids double-grounding it) but isn't where new
capability is targeted for now.

---

## The mental model — 9 capability pillars

Pillars are the *why*; phases are the *how*. One pillar can span several phases.

| Pillar | What it is | Status | Phase(s) |
| --- | --- | --- | --- |
| **1. Brain** (memory) | One Obsidian-linked vault every surface recalls from | **Shipped** | 1 ✅ |
| **2. Router** (cost) | Cheapest capable model per task | Real — needs slug tuning | ongoing |
| **3. Conversation** (I/O) | Text (have) + voice in/out + realtime talk + camera vision | Text only | 3, 4, 5, 9, 10 |
| **4. Knowledge** (current) | Web search, news, gaming/TV/movies, "real people" opinions | **Shipped** | 2 ✅ |
| **5. Hands** (action) | Computer control, image/video gen — **human-in-the-loop** | Missing | 6, 12 |
| **6. Life-OS** (coach) | Schedule, goals, habits, finances, check-ins | Missing | 8, 14 |
| **7. Ambient** (senses) | Weather, indoor temp, live status — needs always-on worker | Missing | 13 |
| **8. Shell** (the face) | Beautiful animated futuristic UI, customizable, metrics | Partial | 5, 7 + polish track |
| **9. Trust** (meta) | Keys server-side, approvals, self-check, honesty | Partial | 11 (gates 12) |

---

## Roadmap (sequenced)

### What counts as a phase

**One phase = one capability that ships and is verified on its own.** Phases 1 and 2 worked
because each had one capability, one infrastructure requirement, and a checklist that could
actually be closed. Split a phase when it:

1. needs a new runtime or dependency for only *part* of itself,
2. mixes "make it work" with "make it safe", or
3. mixes capability with cosmetics.

The original plan violated all three — "Conversation" bundled voice with vision, "Hands" bundled
computer control with image generation, and "Shell polish & Trust" bundled animation with
approvals. Re-cut:

| # | Phase | Ships alone because | New infra |
| --- | --- | --- | --- |
| 1 ✅ | **Brain** (memory) | linked vault + recall; everything else reads from it | — |
| 2 ✅ | **Knowledge / grounding** | web search, page reading, feeds | — |
| 3 ⏸ | **Voice in** — talk to it | **on hold** — browser speech engine unavailable outside Chrome/Safari | see [PHASE_3.md](./PHASE_3.md) |
| 4 | **Voice out** — it talks back | different provider surface, its own UX question | none (browser) |
| 5 | **Realtime conversation** — talk *with* it | own page + turn loop; needs 3 + 4 | none (OpenRouter audio) |
| 6 | **Media generation** | image/video jobs; `app/api/jobs/*` stubs already return 501 | worker |
| 7 | **Themes** | multiple themes incl. a clean Jarvis-futuristic one, picked in Settings | none |
| 8 | **Life-OS data model** | goals/habits/schedule as structured vault notes + tools | none |
| 9 | **Vision** — show it something | image input end-to-end via a multimodal model | none |
| 10 | **Local ML sidecar** *(optional)* | swaps voice to fully private behind the same seam | FastAPI + models |
| 11 | **Trust & approvals** | approval gate, action log, self-check — **gates Phase 12** | none |
| 12 | **Hands** — computer control | suggest-only, then approve-then-act behind Phase 11 | none |
| 13 | **Always-on daemon** | background process: weather, indoor temp, reminders | worker |
| 14 | **Proactive coach** | daily/weekly review; needs 8 (data) + 13 (scheduler) | — |

### Phase 5 in a bit more detail — the "Jarvis moment"

Voice in (3) puts speech into a text box; voice out (4) reads replies aloud. Neither is a
*conversation*. Phase 5 is the turn loop and its own surface:

- **A separate page** (`app/talk/`), full-bleed, minimal chrome — an **audio-reactive animation**
  as the primary surface, transcript secondary. Reuses the hand-rolled canvas approach already in
  `components/BrainGraph.tsx` / `BrainMap.tsx` (rAF, dpr scaling, no libraries), driven by a Web
  Audio `AnalyserNode` on both the mic and the playback, so it visibly listens and visibly speaks.
  Colors come from CSS tokens, so **Themes (7) restyles it for free**.
- **Decided transport: chained, on OpenRouter.** mic → STT → the existing `/api/agent` → TTS →
  speakers, using the key already in `.env`. OpenRouter added `/audio/transcriptions` and
  `/audio/speech` in April 2026 but has **no speech-to-speech**, so the loop is ours to
  orchestrate — which is the point: it keeps the brain, grounding, MCP tools, and cost logging.
  ~1.5–3s per turn, fractions of a cent. True speech-to-speech (OpenAI Realtime, WebRTC,
  sub-second) sits behind a `REALTIME_PROVIDER` seam for later; it costs $0.05–0.15/min **and**
  runs outside the agent loop, so every tool would have to be re-declared as a realtime function.
- **The hard part is the loop, not the visuals**: end-of-utterance detection, barge-in (stop
  playback the instant the user speaks), echo suppression so the mic never hears the TTS, and
  clean recovery when a turn fails mid-flight.
- **Cost visible while talking** — a spoken conversation spends faster than typing, so the live
  session cost belongs on-screen, with `MONTHLY_SPEND_LIMIT` still enforced.

**Trust is a numbered phase and a gate, not a vibe.** Left as "layered in as we go" it would
never land; Phase 12 (letting the assistant act) does not start until Phase 11 ships.

### Continuous track — polish

Non-theme UI work (animation, session UX, brain-map refinement) is **not** a phase. It has no
gate and no dependencies, so it runs as small named slices picked up between phases — e.g.
`S1 brain-map polish`, `S2 session UX`. Themes earned phase status because it's a real
refactor (tokens, canvas colors, a settings surface); the rest is taste applied continuously.

---

## Phase details

Each phase is broken out into its own file as we work through it:

- **Phase 1 — Brain upgrade** → [PHASE_1.md](./PHASE_1.md)
- **Phase 2 — Knowledge / grounding** → [PHASE_2.md](./PHASE_2.md)
- **Phase 3 — Voice in** → [PHASE_3.md](./PHASE_3.md)
- Phases 4–13 — extracted into their own files as we reach them.

**Cross-cutting:** [ARCHITECTURE.md](./ARCHITECTURE.md) — runtime strategy (stay single-runtime Node; add a narrow FastAPI ML sidecar only at **Phase 10**, and only if voice must be fully local).

---

## Open decisions deferred
- **Voice provider** — **reopened.** Browser speech recognition was tried and removed: Chromium
  builds that aren't Google Chrome (Brave, Arc, Electron) ship without Google's speech endpoint
  and fail with `network`, so it isn't a portable base. When voice returns, the answer is
  server-side Whisper through OpenRouter's `/audio/transcriptions` — no new key, works in every
  browser. Full write-up in [PHASE_3.md](./PHASE_3.md).
- **Hands**: begin suggest-only; move to approve-then-act once Phase 11 (Trust) ships.
- **Always-on daemon** — Phase 13, after the interactive core feels good.
- **Local ML sidecar** — Phase 10, and only if browser voice proves too limited or too public.
- **Realtime transport** — decided at Phase 5: **chained through `/api/agent` on OpenRouter**,
  behind a `REALTIME_PROVIDER` seam. True speech-to-speech (OpenAI Realtime) becomes a second
  provider only if latency justifies maintaining a second agent stack outside the tool loop.
