# Agent OS — Mission Control (Next.js)

One dashboard for every model, agent, and tool. Cloud-first: OpenRouter is the
programmatic backbone; Claude Pro/Code stays your hands-on workshop; Ollama is
an optional free/private tier.

## Quick start
```bash
cp .env.example .env    # add your OPENROUTER_API_KEY, set MONTHLY_SPEND_LIMIT
npm install
npm run dev             # http://localhost:3000
```
Deploy target: a Proxmox LXC behind the Cloudflare tunnel (`npm run build && npm start`, port 3100).

## How the folders map to the five layers

```
agent-os-dashboard/
├── app/
│   ├── page.tsx                  # LAYER 1 — homepage: the BrainGraph (live system map)
│   ├── layout.tsx                #           app shell (sidebar + main)
│   ├── globals.css               #           ops-room design tokens
│   ├── chat/[model]/page.tsx     #           chat panel per category/model
│   ├── tools/page.tsx            #           image/video tool cards (job queues)
│   ├── bench/page.tsx            # LAYER 5 — Golden bench leaderboard surface
│   └── api/
│       ├── models/route.ts       # LAYER 1 — OpenRouter model list for the sidebar
│       ├── chat/route.ts         # LAYERS 2+3 — routes, injects vault context, logs cost
│       ├── route/route.ts        # LAYER 3 — Tier 2 classifier (LLM-as-router)
│       ├── usage/route.ts        # LAYER 5 — monthly spend for the SpendMeter
│       └── jobs/
│           ├── image/route.ts    # image generation job endpoint (stub)
│           └── video/route.ts    # video generation job endpoint (stub)
├── components/
│   ├── BrainGraph.tsx            # the signature element — neural map of the OS
│   ├── Sidebar.tsx               # LAYER 1 — every model/tool in one place
│   └── SpendMeter.tsx            # LAYER 5 — wallet guardrail, always visible
├── lib/
│   ├── openrouter.ts             # provider client
│   ├── router.ts                 # LAYER 3 — Tier 1 table + Tier 2 classifier
│   ├── vault.ts                  # LAYER 2 — context loader + daily log writer
│   └── costlog.ts                # LAYER 5 — usage.jsonl + spend limit check
├── config/
│   └── routing.yaml              # LAYER 3 — the routing table (grading loop edits this)
├── vault-sample/                 # LAYER 2 — vault shape; point VAULT_PATH at the real one
│   ├── profile/  homelab/  projects/  decisions/  benchmarks/  daily/
└── data/
    └── usage.jsonl               # LAYER 5 — cost log (gitignored)
```

## Build order inside this repo
1. Add your OpenRouter key; replace placeholder model slugs in `config/routing.yaml`
2. Point `VAULT_PATH` at the Nextcloud-synced vault; seed `profile/`
3. Build the chat UI in `app/chat/[model]/page.tsx` (TODO prompt is in the file)
4. Wire image/video APIs in `app/api/jobs/*` once chosen (verify they have real APIs)
5. Add a vault-markdown reader to `app/bench/page.tsx`

## Guardrails baked in
- `MONTHLY_SPEND_LIMIT` — `/api/chat` returns 429 past the ceiling
- All keys server-side only; nothing in client code
- Every call logged to `data/usage.jsonl` (model, category, tokens, cost)
