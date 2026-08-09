# Phase 1 — The Brain upgrade

> Part of the [ROADMAP.md](./ROADMAP.md) sequence. This is the foundation phase:
> everything in later phases (knowledge grounding, the coach, voice) recalls from
> the brain built here.

## Why this first

The vault already exists and is injected into every chat (`lib/vault.ts`), but it's
naive — `contextFor(topic)` dumps *whole folders* of markdown as raw text, with **no
`[[wikilink]]` graph and no relevance recall**. This phase turns it into a real
Obsidian-style brain built on **progressive disclosure**: every note carries a small
frontmatter "card" (title + summary + tags), the model skims cards to decide what's
relevant, then loads only the full notes it actually needs.

This mirrors how Claude **Skills** work — frontmatter `name`/`description` is always
cheap-to-scan; the full `SKILL.md` body loads on demand. Brain notes become loadable
the same way (`read_note`), and the agent already advertises skills this way at
`lib/agent.ts:24`.

**Guiding constraint:** free-first and transparent. Recall is deterministic
(keyword/tag search over human-written cards + link expansion) — **no embeddings, no
vector store, no Ollama dependency in v1.** Those are a documented scale-later tier
(see below), not part of this phase.

---

## The recall model — cards, not dumps

**Tier 1 — the card index (the menu).** Every note has frontmatter:
```markdown
---
title: Routing decisions
summary: Why we route cheap-first and escalate on failure; the tier-1/2/3 ladder.
tags: [architecture, cost, router]
updated: 2026-08-08
---
```
The brain builds a list of all cards `{title, summary, tags, path, links}`. A card is
~40–60 tokens vs ~500–2000 for a full note — that gap is the whole win.

**Tier 2 — search + expand + read (the loop):**
1. `search_brain(query)` → keyword/tag/title match over the cards, returns the matching cards.
2. **1-hop link expansion** → also add the *cards* of notes one `[[link]]` away from each hit (forward links + backlinks). This is where the Obsidian-style connections pay off: the note you need is often the one a match links to, not the match itself. Add neighbors' cards only (cheap), cap ~5 per hit, depth = 1.
3. `read_note(path)` → the model pulls the full body only for the few notes it decides it wants.

Profile notes (`profile/`) are still **always** injected, unchanged.

---

## Deliverables

### 1. Brain index + link graph — new `lib/brain.ts`
- Walk `VAULT_PATH` for all `.md`; parse **frontmatter** (title/summary/tags) and **`[[wikilinks]]`** (incl. `[[note|alias]]`).
- Build forward-link + **backlink** adjacency and the card list. Cache in `data/brain-index.json`, invalidated by file mtime (same lightweight spirit as `lib/openrouter.ts`'s 1hr cache).
- Reuse the existing fs walk pattern from `app/api/files/route.ts` rather than writing a new one.
- **Missing frontmatter** (most of the existing vault): auto-derive a summary (first meaningful line, or a cheap local model if available) so no note is invisible; never *required* to hand-tag.

### 2. Recall tools — `search_brain`, `read_note` in `lib/tools.ts`
- Add both alongside `use_skill`/`run_subagent`, so **every tool-capable model** gets them through the unified runtime.
  - `search_brain(query)` → matching cards + 1-hop neighbor cards (see recall model above).
  - `read_note(path)` → full note body.
- Advertise the brain the way skills are advertised in `lib/agent.ts` — e.g. *"Search your memory with search_brain; load a note with read_note."*
- Retire the whole-folder dump in `contextFor` for topic content; keep `contextFor` only for the always-on `profile/`.

### 3. Memory write-back — a `remember` tool
- Add a `remember` tool in `lib/tools.ts` so the assistant can save a durable fact as a linked note (frontmatter card + `[[links]]` to related notes it names) — which keeps the card index self-reinforcing.
- Consistent with **suggest-only**: writes go to a `vault/inbox/` staging folder for review, not straight into the canonical graph.

### 4. See the brain — new `/brain` page (a first taste of the "futuristic" UI)
- New `app/brain/page.tsx` + `components/BrainMap.tsx`, **reusing the canvas/animation approach from `components/BrainGraph.tsx`** (drift, breathing pulse, click-to-isolate) — but nodes = vault notes, edges = `[[links]]`.
- Click a node → read the note + its backlinks. New read-only `GET /api/brain` serves the card index + graph.
- Add a "Brain" nav entry in `components/Sidebar.tsx`.

---

## Scale-later: embeddings & vector store (NOT in this phase)

Cards + keyword search + link expansion handle a personal vault well past where it
matters. Add heavier machinery **only when a real symptom appears**, not on a
schedule. The switch points, with the token math behind them (card ≈ 50 tokens):

| Vault size | Mechanism | Notes |
| --- | --- | --- |
| **≤ ~200 notes** | `search_brain` over cards (this phase) | Menu is ≤ ~10k tokens; could even inject whole. |
| **~200–500** | Same — keyword/tag search over cards | No change needed; search already avoids injecting everything. |
| **~500–800** | **Add embeddings** *(vectors in JSON/SQLite, brute-force cosine — still no external DB)* | Only if keyword search starts *missing* notes you know are relevant. |
| **~2,000+** | Consider a real indexed vector store (sqlite-vec / pgvector) | Only when brute-force cosine is no longer instant. Most personal vaults never reach this. |

**The real trigger is qualitative, not a counter:** *"keyword search over cards is
starting to miss notes I know are there."* If that never happens, embeddings never
ship — and at the current expected size, **hitting 800 notes is unlikely**, so treat
this whole section as a known upgrade path, not a planned task. Caveat: if summaries
run long (~100 tokens/card), halve every threshold.

---

## Guardrails honored
- No new dependency in v1 (recall is pure keyword/tag + graph over local files). Embeddings/vector store are explicitly deferred.
- One canonical memory — the vault stays the single brain (no second memory store); `data/brain-index.json` is a derived cache, not a source of truth.
- All model calls still logged through `lib/costlog.ts`.

---

## Verification

1. `npm run dev`, open `/brain` → the graph renders your real vault notes with `[[link]]` edges; click isolates a node and shows its backlinks.
2. Seed two linked notes (e.g. `projects/agent-os.md` with a `summary:` card, linking `[[decisions/routing]]`). Ask the workspace a question about the project → confirm `search_brain` matches the project card and **1-hop expansion** surfaces the linked decision note, then the model `read_note`s only those — not the whole folder.
3. Ask about something whose answer lives in a note that *doesn't* match the query wording but *is linked* from one that does → confirm 1-hop expansion still finds it.
4. Ask it to "remember" a fact → confirm a linked `.md` lands in `vault/inbox/` for review, with a frontmatter card + `[[links]]`.
5. Confirm a note with **no frontmatter** still shows up in `search_brain` (auto-derived summary), so nothing in the existing vault is invisible.
6. Check `/metrics` → recall stays within the token budget (cards scanned, few full notes read).

---

## Implementation checklist

Work top to bottom. **Every box must be checked before Phase 1 is considered done.**
Do not check a box you have not actually verified.

### A. Brain index + link graph (`lib/brain.ts`)
- [x] `lib/brain.ts` created; walks `VAULT_PATH` for all `.md` reusing the fs-walk pattern from `app/api/files/route.ts` (no new bespoke walker).
- [x] Parses frontmatter (`title`, `summary`, `tags`) and body `[[wikilinks]]`, including `[[note|alias]]` and `[[note#heading]]` forms; links resolved by path / basename / title.
- [x] Builds a card list `{title, summary, tags, path, links}` **and** forward-link + backlink adjacency.
- [x] Notes missing frontmatter get an auto-derived title (first `# heading`) + summary (first meaningful line) — none are excluded from the index. *(No model call; kept dependency-free.)*
- [x] Index cached to `data/brain-index.json`, invalidated by an mtime signature over all files; any change rebuilds. `remember` invalidates the in-memory cache immediately.

### B. Recall tools (`lib/tools.ts` + `lib/agent.ts`)
- [x] `search_brain(query)` added: keyword/tag/title/path match over cards, returns matching cards.
- [x] **1-hop expansion** implemented: adds neighbor *cards* (forward + backlinks), depth = 1, capped 5 per hit — cards only, not full bodies.
- [x] `read_note(path)` added: returns the full note body, guarded against path traversal outside the vault.
- [x] All three registered alongside `use_skill`/`run_subagent` so **every** tool-capable model gets them via the unified runtime.
- [x] Brain advertised in the system context in `lib/agent.ts` ("search your memory before answering from assumption").
- [x] Whole-folder topic dump dropped from the agent path (`lib/agent.ts` now uses new `profileContext()`); `profile/` still always injected. *(Legacy `contextFor` left intact for `/api/chat`, which has no tools.)*

### C. Memory write-back (`remember` tool)
- [x] `remember` tool added; writes a note with a frontmatter card + `[[links]]` to related notes it names.
- [x] Writes land in `<vault>/inbox/` (staging), never directly into the canonical graph (suggest-only).

### D. Brain UI (`/brain`)
- [x] `GET /api/brain` added (read-only): graph payload; `?path=` returns one note's body for the panel.
- [x] `components/BrainMap.tsx` created — canvas with drift/breathe/click-to-isolate like `BrainGraph.tsx`; force-directed layout since the graph is dynamic (nodes = notes, edges = `[[links]]`).
- [x] `app/brain/page.tsx` added; clicking a node shows title/tags/summary, its **backlinks** (clickable), and full body.
- [x] Nav entry ("Memory" → `/brain`) added to `components/Sidebar.tsx`. *(Labeled "Memory" to distinguish from the existing "Brain map" system graph at `/`.)*
- [x] Styling uses existing `app/globals.css` tokens (`--core`, `--line`, `.panel`, `.data`) — ops-room dark aesthetic, no new CSS framework.

### E. Guardrails (must all hold)
- [x] No embeddings / vector store / Ollama dependency introduced in this phase (scale-later only).
- [x] `data/brain-index.json` is a derived cache — deleting it rebuilds identically; the vault stays the single source of truth.
- [x] Recall is card-first (cheap keyword scan; only notes the model chooses are read in full) — no full-folder dump.
- [x] No new model calls added by recall (auto-summary is heuristic, not an LLM call); existing usage logging via `lib/costlog.ts` unchanged.

### F. Build & quality gates
- [x] `npx tsc --noEmit` passes (no type errors).
- [x] `npm run build` succeeds (`/brain` + `/api/brain` compiled; no RSC-vs-client errors).
- [x] Route files under `app/api/**` export only handlers + Next config; shared logic lives in `lib/brain.ts`.

### G. End-to-end verification (run the app)
- [x] Step 1 — `/brain` served, heading + nav render, `/api/brain` returns cards/edges/backlinks (verified on a scratch vault via dev server + curl).
- [x] Step 2 — search match + 1-hop: `search_brain("routing")` → matches `decisions/routing.md`, 1-hop surfaces `projects/agent-os.md` via backlink (verified via unit harness against `lib/brain.ts`).
- [x] Step 3 — linked-but-non-matching note found via 1-hop expansion (same harness).
- [x] Step 4 — `remember(...)` writes a linked card into `inbox/`, which is then re-indexed with its edge (verified).
- [x] Step 5 — no-frontmatter note surfaces via auto-derived title/summary (`search "scratch"` → hit after the heading-title fix).
- [x] Step 6 — recall stays card-first / within budget: `/api/brain` and search return only cards; full bodies only via explicit `read_note`.
- [ ] **Live-model chat pass (recommended, needs a real API/model call):** open a workspace session and confirm the model actually *calls* `search_brain` → `read_note` and answers from a linked note. Underlying functions are proven; the in-the-loop tool-calling was not exercised with a live model (avoids spend). Run once against your real vault to close this out.

### H. Done definition
- [x] Every box above verified by unit harness + HTTP against a scratch vault (not assumed) — except the single live-model chat pass noted in G, left for a real run.
- [ ] `plan/ROADMAP.md` Phase 1 marked complete once the live-model chat pass is confirmed. Phase 2 already extracted (`PHASE_2.md`).
