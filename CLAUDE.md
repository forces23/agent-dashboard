# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A personal "Agent OS": one Next.js dashboard where every model, agent, and tool lives,
with a shared markdown memory vault and a global tool registry (MCP / skills / subagents)
that any model can use. **Personal use — coding, learning, planning. Not a homelab/infra
tool**; the homelab is only a hosting target. Don't drift toward server monitoring / SRE features.

**Primary runtime: OpenRouter.** The AI-SDK agent loop at `/api/agent` (`lib/agent.ts`) is the
heart of the chat — the main API every capability (memory/brain, grounding, skills, subagents,
MCP tools, cost-routing) is built on. New sessions default to `auto`, which routes to OpenRouter.
The Claude-subscription terminal path is **kept but secondary** (may expand later); build new
capability on the shared OpenRouter runtime so all models benefit. See `plan/ROADMAP.md`
("Primary runtime — OpenRouter first").

## Commands

```bash
npm run dev      # Next dev server (port 3000)
npm test         # Vitest security/unit suite
npm run build    # production build — bundling + RSC/client boundary check
npm start        # production server on port 3100
npx tsc --noEmit # typecheck only (fast)
```

There is **no lint script**. Verify changes with `npm test`, `npx tsc --noEmit`,
and `npm run build` (catches Next bundling / RSC-vs-client issues). Server code that
shells out to `claude` or hits MCP can only be truly verified by running it — start the dev
server and `curl` the route.

## Architecture — the big picture

### Two chat runtimes (the thing to understand first)

Chat is NOT one code path. A session's **target** decides which runtime handles it. Runtime 2 is
**primary** (the OpenRouter path, and the `auto` default); runtime 1 is **kept but secondary**:

1. **Claude subscription** *(secondary — kept, may expand later)* (`target.kind === "subscription"`) →
   **`app/api/claude/route.ts`** spawns the local **`claude` CLI** (`claude -p --output-format stream-json`)
   and streams its events. This uses your **claude.ai login** (free, connectors, all slash commands / `/compact`).
   UI: `components/ClaudeChat.tsx`.

2. **Everything else — the PRIMARY runtime** (OpenRouter / Ollama / direct-Anthropic models) →
   **`app/api/agent/route.ts`** runs the **Vercel AI SDK** agent loop (`lib/agent.ts`: `streamText` +
   `stopWhen: stepCountIs`). This is where **the memory brain (`search_brain`/`read_note`/`remember`),
   MCP tools, skills (`use_skill`), and subagents (`run_subagent`) work for any tool-capable model**
   (`lib/tools.ts`). The `auto` target routes here via `config/routing.yaml` (mostly OpenRouter slugs).
   UI: the generic branch of `components/SessionView.tsx`.

`app/api/chat/route.ts` is the **older** plain-completion + routing/escalation path
(`lib/router.ts`, `lib/openrouter.ts`); the workspace generic chat now uses `/api/agent`, but
`/api/chat` still backs the Tier-2 classifier and remains for reference.

Both streaming routes emit **SSE** (`data: {json}\n\n`). The UIs parse them the same way; the
`/api/agent` event shape is `{type: text|tool-call|tool-result|result|fatal|done}`.

### Model-id routing convention (`lib/providers.ts`)

`resolveModel(id)` dispatches by id prefix — this is the core convention:
- `anthropic-direct/<model>` → **direct Anthropic API** (`@ai-sdk/anthropic`, needs `ANTHROPIC_API_KEY`)
- `ollama/<model>` → local Ollama (OpenAI-compatible at `${OLLAMA}/v1`)
- anything else → the slug is an **OpenRouter** model

Note OpenRouter's Claude is `anthropic/claude-sonnet-4.6` (slash) vs the direct API's
`anthropic-direct/...` — different prefixes on purpose. The Subscription/API switch in
`SessionView` flips a Claude session between `subscription` and `anthropic-direct/...`.

### Workspace UI

`components/SessionsProvider.tsx` holds all sessions in React context, **persisted to
localStorage** (`agentos.sessions.v1`) — survives reloads incl. Claude `--resume` handles.
The sidebar (`Sidebar.tsx`) renders the session list; `Workspace.tsx` renders the active one;
`SessionView.tsx` dispatches to `ClaudeChat` (subscription) or the generic streaming chat.
`CapabilitiesPanel.tsx` (the 🧩 left rail) shows the global registry on every session.

### Global registry (shared by both runtimes)

One source of truth, so anything set up is usable by every model:
- **MCP servers**: repo-root **`.mcp.json`** (`lib/mcp.ts`), edited via `/api/mcp` + Settings.
  `claude` reads it natively; the AI-SDK runtime parses it in `lib/tools.ts` (MCP client loaded
  by **dynamic import** of `@modelcontextprotocol/sdk` inside try/catch, so a bad server degrades
  gracefully). `claude mcp list` also surfaces claude.ai connectors (Claude-only).
- **Skills/commands**: `~/.claude/skills/*/SKILL.md`, `~/.claude/commands/*.md` (+ project `.claude/…`).
- **Subagents**: `~/.claude/agents/*.md`. Listed via `/api/commands`, `/api/agents`.
- **Images** (`lib/image.ts`): `generate_image` + `POST /api/jobs/image`, via OpenRouter's
  `/api/v1/images`. Text-to-image and image-to-image are the **same call** — `input_references`
  makes it an edit, and every image model supports it. Local `/media/...` paths are inlined as
  base64 because OpenRouter can't fetch `localhost`. Output goes to `public/media/` (gitignored)
  so Next serves it statically. Model via `IMAGE_MODEL` (default `qwen/qwen-image-3`, ~$0.03/image).
  **This is the only path that logs real spend** — OpenRouter returns `usage.cost`, unlike the
  AI-SDK chat path's `costUsd: 0`. Guarded by `overLimit()` before it spends.
- **Weather** (`lib/weather.ts`): `get_weather`, Open-Meteo — free, keyless, no MCP server needed.
  Location resolves: explicit arg → the profile's `location:` → this machine's IP (`ip-api.com`)
  → ask. Not logged to `costlog` on purpose: it's unmetered, and a row would skew the search quota.
- **Grounding** (`lib/search.ts`, `lib/feeds.ts`): `search_web` / `fetch_url` / `read_feed`.
  Feeds are **config, not code** — `config/feeds.yaml`, one parser per `kind` (rss|json).
  Status at `/api/grounding`. Subscription sessions skip these (the `claude` CLI has its own).

### Memory (brain) vs capability (registry) — keep these apart

`<VAULT>/profile/*.md` is the **always-on** slice — injected into every turn by `profileContext()`,
so it must stay small (~30-40 lines). `profileField(key)` reads machine-usable frontmatter from it
(`location`, `timezone`, `units`) so tools can act without the model relaying the value. Long-form
material goes in normal vault folders and is reached on demand via `search_brain`.

The **brain** is memory: your vault notes, indexed by `lib/brain.ts` (cards + `[[links]]`,
cached in `data/brain-index.json`), reached via `search_brain` / `read_note` / `remember`.
The **registry** above is capability. Skills are not memory and don't live in the vault;
the brain only borrowed the progressive-disclosure *pattern* (cheap card, full body on
demand). Grounding is capability; what it retrieves becomes memory only via `remember`.

### Memory vault, cost, metrics

- **Vault** (`lib/vault.ts`): `profileContext()` injects `profile/` into every agent turn;
  everything else is reached on demand through the brain's `search_brain`. (`contextFor(topic)`
  is the older whole-folder dump, still used by the tool-less `/api/chat`.)
- **Cost/metrics**: every model call appends to `data/usage.jsonl` (`lib/costlog.ts`).
  `usageMetrics()` → `/api/usage` → the **Metrics** page (`components/Metrics.tsx`, Console).
  `MONTHLY_SPEND_LIMIT` is enforced (`overLimit()`) in `/api/agent` and `/api/chat`.
  Known gap: AI-SDK cloud calls log `costUsd: 0` (pricing not computed).
- **Grounding quota**: web/feed calls log a `category: "search"` row and are capped by
  **call count**, not dollars (`searchOverLimit()`, `SEARCH_DAILY_LIMIT`) — free search
  tiers meter requests, and the `costUsd: 0` gap makes the count the only real signal.

## Critical gotchas

- **Production fails closed without `AGENT_OS_ACCESS_TOKEN`.** Browser auth uses an HttpOnly
  session cookie; API automation may use the token as a Bearer credential. `npm run dev` and
  `npm start` bind to loopback. Filesystem/project paths must pass `AGENT_OS_ALLOWED_ROOTS`,
  and the web app never permits Claude `bypassPermissions`. Keep these boundaries intact.
- **`ANTHROPIC_API_KEY` breaks the subscription.** When that key is in the env, the `claude`
  CLI prefers API billing AND **disables claude.ai connectors** (e.g. Google Drive). So every
  `claude` CLI spawn uses **`lib/claude-env.ts` `claudeEnv()`** to strip it. The direct-Anthropic
  AI-SDK path (`/api/agent`) is the opposite — it *needs* the key present. Don't remove the strip.
- **`claude` CLI ≥ 2.1.205** is required for arg-form slash commands (`/model sonnet`, `/mcp`,
  `/config key=value`) to work in `-p`; `--forward-subagent-text` needs ≥ 2.1.211.
- **Route files** must only export handlers + Next config (`runtime`, etc.). Put shared helpers
  in `lib/` (e.g. `lib/mcp.ts`), never export them from `app/api/**/route.ts`.
- **`ai@7` removed its built-in MCP client** — use `@modelcontextprotocol/sdk` directly. Verified
  stream field names: text part `.text`; `tool-call.toolName/.input`; `usage.inputTokens/outputTokens`.

## Environment (`.env`, server-side only)

`OPENROUTER_API_KEY` (cloud backbone) · `ANTHROPIC_API_KEY` (optional; direct Anthropic + Claude
API switch) · `OLLAMA_BASE_URL`/`LOCAL_AI_BASE_URL` · `VAULT_PATH` · `MONTHLY_SPEND_LIMIT` ·
`CLAUDE_BIN` (override `claude` path). `config/routing.yaml` = Tier-1 category→model table.

Golden bench (`lib/bench.ts`): model selection from **OpenRouter alone** — no second key.
`/api/v1/models` carries Artificial Analysis scores (`benchmarks.artificial_analysis`:
intelligence / coding / **agentic**), design-arena elo, price, context, tool support, and
`reasoning.default_enabled`. `?category=<programming|technology|science|academia|finance|legal|
marketing|translation|health|trivia|roleplay>` returns ~20 models ranked by real usage.
Categories in `config/routing.yaml` declare a **goal** (agentic / smartest / coding / value /
cheapest) plus constraints (`usedFor`, `noReasoning`, `minIndex`, `maxPrice`, `minContext`); the
bench resolves each every 8h and **auto-applies** to that file, logging to
`data/routing-changes.jsonl`. A model breaking its own constraints is evicted immediately;
otherwise a swap needs a real margin. `classifier` and `agent-driver` are `internal: true`
(never offered to the router) and pinned.

**`noReasoning` exists for a measured reason:** reason-by-default models spend a small token
budget on thought and return EMPTY content. That silently collapsed all routing into the default
category once, and made a "fast" pick return nothing. The flag catches most, not all — verify a
new pick actually answers.

Grounding: `SEARCH_PROVIDER` (`brave`|`tavily`|`openrouter`; auto-detected from whichever key
is set) · `BRAVE_API_KEY` / `TAVILY_API_KEY` · `SEARCH_DAILY_LIMIT` (default 100 calls/day).
With none set, `search_web` returns "search unavailable" and the model answers from memory
instead of erroring. `config/feeds.yaml` = the news/discussion feed table.

Reddit (optional): `REDDIT_CLIENT_ID` / `REDDIT_CLIENT_SECRET` (a free "script" app at
reddit.com/prefs/apps) + optional `REDDIT_USER_AGENT`. Set → the feed's `auth:` variant
uses the OAuth JSON API at 100 req/min; unset or invalid → it silently falls back to the
keyless RSS endpoint (~10 req/min, 429s quickly). `lib/reddit.ts` holds the token, cached
in memory until a minute before expiry.

## Conventions

- Match the surrounding code: inline styles with the CSS custom-property tokens in
  `app/globals.css` (`--bg`, `--core`, `--agent`, `--provider`, `--line`, `--text-dim`,
  `--font-data`), no CSS framework. Keep the ops-room dark aesthetic.
- Chat surfaces stream and show a live activity log (tool/subagent steps) — mirror that pattern
  when adding a model surface rather than doing one-shot requests.
