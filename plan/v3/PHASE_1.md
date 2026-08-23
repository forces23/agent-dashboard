# V3 Phase 1 — Daily Command Center Implementation Plan

> **For Hermes:** Use the test-driven-development skill while implementing this plan. Complete one vertical slice at a time and independently review the finished phase before calling it complete.

**Goal:** Replace the current topology-first home page with a useful, honest, responsive first screen for the user’s real day while keeping Agent OS local-development-first and deferring V3 Phase 0 production deployment.

**Architecture:** Add one typed server-composed `TodayView` contract that aggregates existing Agent OS capabilities without exposing secrets or forcing optional integrations. The dashboard renders every card from this contract, including explicit `ready`, `stale`, `unavailable`, `planned`, and `error` states. Existing chat runtimes, durable conversations, Brain, metrics, and capability pages remain intact.

**Tech Stack:** Next.js App Router, React 19, TypeScript, Zod, existing SQLite conversation repository, Open-Meteo weather integration, existing Agent OS capability/status APIs, Vitest, inline CSS using the current design tokens.

---

## 1. Product decision

V3 Phase 0 is deferred. Phase 1 will run in the current local development environment and must not require:

- Docker or Docker Compose.
- Proxmox deployment.
- Tailscale, a WAF, or public ingress.
- A durable scheduler or worker.
- Production backup automation.
- PostgreSQL.
- FastAPI.
- A continuously running server.

Phase 1 may define clean server-side contracts that can later be hosted in Phase 0, but it must not implement production infrastructure as a side effect.

The phase produces an **on-demand Daily Command Center**, not an automated morning briefing. Scheduled morning and evening delivery remains V3 Phase 4.

---

## 2. User outcome

Opening Agent OS should answer, in order:

1. What matters right now?
2. What is the weather doing today?
3. What is coming up?
4. What should I do next, and why?
5. Can I continue recent work quickly?
6. Which Agent OS capabilities are actually available?

The first screen must remain useful with no Google account, task system, map provider, or other optional integration connected.

---

## 3. Scope

### 3.1 Included

- A new Daily Command Center at `/`.
- A typed, server-composed `TodayView` response.
- Time-aware greeting and current date.
- A curated, attributable motivational quote.
- Structured current weather and short hourly/daily outlook.
- Sunrise, sunset, rain-window, and severe-weather presentation when the provider supplies sufficient data.
- Recent conversations with one-click continuation.
- A deterministic “next best action” with a visible explanation.
- Calendar timeline states, including an honest disconnected/planned state.
- Priority, workout, and goal cards that distinguish live data from future Phase 2/3 capability.
- Capability-aware quick actions.
- Compact system-health summary.
- A link to the existing full Brain topology instead of placing that topology on the home page.
- Responsive phone, tablet, and desktop layouts.
- Installable PWA metadata and icons, while remaining explicit that offline agent execution is not supported.
- Keyboard, screen-reader, contrast, reduced-motion, loading, empty, stale, degraded, and error behavior.
- Automated tests, real browser QA, accessibility checks, and independent review.

### 3.2 Explicitly excluded

- Production deployment work from Phase 0.
- A new task, goal, XP, streak, or recurrence database; those belong to Phase 2.
- Workout persistence, timers, rounds, or personal records; those belong to Phase 3.
- Scheduled briefings, notifications, and background execution; those belong to Phase 4.
- Gmail or Google Calendar OAuth; those belong to Phase 5.
- Live traffic, routing, departure calculations, or local discovery; those belong to Phase 6.
- Voice, wake words, or realtime audio; those belong to Phase 8.
- Automatic email, SMS, purchasing, deletion, or physical-device actions.
- FastAPI or PostgreSQL migration; those belong to V4.
- Fabricated dashboard data used to make disconnected cards look complete.

---

## 4. Honesty rules

Every dashboard section must use one of these states:

```ts
type SourceState =
  | "ready"
  | "stale"
  | "unavailable"
  | "planned"
  | "error";
```

Each section also carries:

- `updatedAt`: when its displayed data was produced, if applicable.
- `source`: a safe public source label, never a credential or raw endpoint containing secrets.
- `message`: a concise explanation for unavailable, planned, stale, or error states.
- `actions`: only actions that can genuinely execute in the current environment.

Required behavior:

- Never render fabricated calendar events, priorities, goals, workout progress, weather, or status.
- Never label a card “connected” based only on configuration presence when a live health check says otherwise.
- Never expose API keys, OAuth tokens, `.env` values, `.mcp.json` contents, filesystem paths, transcript contents, or precise private location details in a public response.
- A stale successful result may be shown when a live refresh fails, but it must be visibly labeled stale and retain the original timestamp.
- An optional integration failure must degrade its own card rather than fail the entire dashboard.
- “Planned” means the product phase has not implemented the source; “unavailable” means the source exists but is not configured or reachable.

---

## 5. Proposed information architecture

### Desktop

```text
┌───────────────────────────────────────────────────────────────────┐
│ Greeting · date · quote                         Overall readiness │
├───────────────────────────────┬───────────────────────────────────┤
│ Next best action              │ Weather now + next hours          │
├───────────────────────────────┼───────────────────────────────────┤
│ Today timeline / calendar     │ Priorities                        │
├───────────────────────────────┼───────────────────────────────────┤
│ Workout                       │ Goals                             │
├───────────────────────────────┴───────────────────────────────────┤
│ Recent conversations                                              │
├───────────────────────────────────────────────────────────────────┤
│ Quick actions                         Capability / system summary │
└───────────────────────────────────────────────────────────────────┘
```

### Phone

```text
Greeting
Next best action
Weather
Timeline
Priorities
Workout
Goals
Recent conversations
Quick actions
System summary
```

Mobile ordering is deliberate: the immediate recommendation and weather appear before operational status.

---

## 6. Typed contracts

### 6.1 New dashboard contracts

Create `lib/dashboard-contracts.ts` containing strict Zod schemas and inferred TypeScript types.

The top-level shape should be equivalent to:

```ts
type TodayView = {
  schemaVersion: 1;
  generatedAt: string;
  timezone: string;
  greeting: {
    salutation: string;
    dateLabel: string;
    quote: {
      text: string;
      author: string;
      source: string;
    };
  };
  nextAction: DashboardSection<NextAction | null>;
  weather: DashboardSection<WeatherView | null>;
  calendar: DashboardSection<CalendarView | null>;
  priorities: DashboardSection<PriorityView>;
  workout: DashboardSection<WorkoutView | null>;
  goals: DashboardSection<GoalView>;
  conversations: DashboardSection<ConversationCard[]>;
  quickActions: DashboardAction[];
  system: DashboardSection<SystemSummary>;
};
```

`DashboardSection<T>` should include the state and provenance fields from the honesty rules. All schemas must be strict and bounded.

### 6.2 Safe location representation

Weather may return a human-readable city/region label. The dashboard contract must not return:

- Latitude or longitude.
- IP address.
- Raw geocoding response.
- Exact street address.
- Provider URL with query parameters.

### 6.3 Conversation cards

Return only what the dashboard needs:

- Session UUID.
- Title.
- Target label.
- Updated timestamp.
- Terminal status of the most recent assistant message, if present.
- Whether a run is currently active when that information is available client-side.

Do not include message bodies or snippets in the initial dashboard response.

---

## 7. Data composition

### 7.1 Server composition boundary

Create `lib/dashboard.ts` as the only server-side composer for `TodayView`.

It should:

1. Resolve safe profile fields such as timezone, units, and configured location.
2. Select a quote from a local curated collection.
3. Request structured weather.
4. Read recent conversations from the existing repository.
5. Read safe capability and system-health summaries through shared library functions, not by HTTP-calling Agent OS’s own routes.
6. Build honest planned/unavailable states for calendar, priorities, workout, and goals.
7. Select a deterministic next action from available evidence.
8. Validate the final response with the output schema before returning it.

Use `Promise.allSettled` or equivalent isolation so one optional source cannot collapse the complete view.

### 7.2 Dashboard API

Create:

```text
GET /api/dashboard/today
```

Route responsibilities:

- Call `buildTodayView()`.
- Return a validated version-1 response.
- Add `Cache-Control: private, no-store` because conversation metadata and location-derived weather are personal.
- Preserve the existing authentication middleware boundary.
- Export only the route handler and Next.js route configuration.

The endpoint is read-only and must not trigger model calls, paid generation, email, messages, or other external actions beyond bounded read-only data retrieval such as weather.

### 7.3 Refresh behavior

- Load once when the dashboard mounts.
- Provide a visible manual Refresh control.
- Refresh when the browser returns to the foreground only if the current view is older than five minutes.
- Do not poll continuously.
- Abort obsolete requests when the component unmounts or a newer refresh begins.
- Preserve the last successful view when a refresh fails and mark it stale.

---

## 8. Vertical implementation slices

### Slice 1 — Lock the dashboard contract

**Objective:** Establish one safe, versioned response before building UI components.

**Files:**

- Create: `lib/dashboard-contracts.ts`
- Create: `tests/dashboard-contracts.test.ts`

**TDD sequence:**

1. Write tests for a valid complete `TodayView`.
2. Verify unknown keys are rejected.
3. Verify malformed timestamps, state values, URLs, and UUIDs are rejected.
4. Verify array sizes and text lengths are bounded.
5. Implement the schemas.
6. Run `npm test -- tests/dashboard-contracts.test.ts` and confirm all tests pass.

**Acceptance:** No dashboard component invents a private ad hoc response type.

---

### Slice 2 — Produce structured weather

**Objective:** Reuse the existing Open-Meteo safety boundary while returning data suitable for visual cards.

**Files:**

- Modify: `lib/weather.ts`
- Create: `tests/weather-dashboard.test.ts`

**Approach:**

- Preserve `getWeather()` for the existing agent tool.
- Extract a shared structured forecast function used by both the text tool and dashboard composer.
- Extend the Open-Meteo request with the minimum required hourly and daily fields for:
  - Current temperature and apparent temperature.
  - Condition code.
  - Hourly temperature and precipitation probability.
  - Sunrise and sunset.
  - Rain-window derivation.
  - Severe-condition state based on documented WMO codes, not model judgment.
- Keep existing guarded fetch, redirects, timeout, and cache behavior.
- Return bounded hourly points rather than the entire provider response.

**Tests:**

- Fahrenheit and Celsius profiles.
- Current conditions and hourly mapping.
- Sunrise/sunset mapping.
- Rain-window calculation.
- Severe-weather classification.
- Missing profile location and failed IP fallback.
- Provider error and cached stale fallback.
- No coordinates in the public weather view.

---

### Slice 3 — Compose recent conversations safely

**Objective:** Show useful recent work without sending transcript content to the first screen.

**Files:**

- Modify if necessary: `lib/conversations.ts`
- Create: `tests/dashboard-conversations.test.ts`

**Approach:**

- Add a repository query for the most recently updated sessions if the existing listing cannot provide a bounded projection efficiently.
- Limit the dashboard to six recent conversations.
- Sort by authoritative server `updatedAt`, newest first.
- Include no message bodies.
- Keep active-run UI state as a client-side enhancement from `SessionsProvider`, rather than persisting a false server state.

**Tests:**

- Empty database.
- Stable newest-first ordering.
- Six-item maximum.
- No transcript content in the projection.
- Terminal status preserved when available.

---

### Slice 4 — Create the system and capability summary

**Objective:** Give the dashboard an honest readiness view without duplicating route logic.

**Files:**

- Create: `lib/capability-health.ts`
- Modify: `app/api/grounding/route.ts`
- Modify: `app/api/mcp/route.ts`
- Modify as needed: `lib/tools.ts`, `lib/mcp.ts`, `lib/brain.ts`, `lib/conversations.ts`
- Create: `tests/capability-health.test.ts`

**Approach:**

Extract safe shared functions used by both the existing APIs and the dashboard composer. The summary should cover:

- Conversation database.
- Memory vault/index.
- Primary model route readiness.
- Local-model availability when configured.
- Search/grounding provider and quota state.
- MCP configured, enabled, and connected counts.
- Media generation configuration.

States should distinguish healthy, degraded, unavailable, and planned. Never execute an expensive model call merely to paint a green status indicator.

**Tests:**

- No keys configured.
- Optional provider disconnected.
- MCP command failure.
- Database healthy/unhealthy.
- Redaction of targets, keys, paths, and exception details.
- Aggregate status becomes degraded when optional capabilities fail but core storage remains usable.

---

### Slice 5 — Implement deterministic next-best-action selection

**Objective:** Recommend one useful action without a paid model call or opaque scoring.

**Files:**

- Create: `lib/next-action.ts`
- Create: `tests/next-action.test.ts`

**Initial evidence order:**

1. Continue an in-progress browser run, if one exists client-side.
2. Continue the most recently updated unfinished or interrupted conversation.
3. Start the configured workout card only after Phase 3 makes that action real.
4. Open today’s calendar only after a calendar source is connected.
5. Configure a missing foundational capability when the dashboard otherwise lacks useful live sources.
6. Start a new conversation with an explicit prompt template.

For Phase 1, likely real outcomes are continuing a recent conversation, resolving a degraded capability, or starting a focused planning conversation.

Each result must include:

- Action label.
- Destination or safe client action.
- One-sentence reason.
- Evidence labels used in the selection.
- No unsupported claim that the action is objectively optimal.

**Tests:**

- Deterministic result for identical input.
- Interrupted recent conversation wins over a generic new chat.
- Unavailable optional integration does not win over useful live work.
- No recommendation can invoke a consequential action directly.
- Explanation references only evidence present in the input.

---

### Slice 6 — Compose and expose `TodayView`

**Objective:** Integrate all live and planned sections behind one authenticated endpoint.

**Files:**

- Create: `lib/dashboard.ts`
- Create: `app/api/dashboard/today/route.ts`
- Create: `tests/dashboard.test.ts`
- Create: `tests/dashboard-route.test.ts`

**Planned section behavior before later phases:**

- Calendar: `unavailable` when no provider exists; explain that Google Calendar arrives in Phase 5.
- Priorities: `planned`; explain that authoritative tasks and priorities arrive in Phase 2.
- Workout: `planned`; show the known 20-minute template as a preview only, with no Start button until Phase 3 implements durable tracking.
- Goals: `planned`; explain that goal tracking arrives in Phase 2.
- Traffic/departure: do not render fabricated time; mark the calendar subfeature planned for Phase 6.

**Tests:**

- Complete live result.
- Every optional source failed.
- Mixed ready, stale, planned, and unavailable states.
- Quote and next-action determinism.
- Output validates against `todayViewSchema`.
- API uses `private, no-store`.
- API contains no secrets, transcripts, coordinates, or raw internal errors.

---

### Slice 7 — Build the dashboard UI

**Objective:** Replace the topology-first home screen with the Daily Command Center.

**Files:**

- Create: `components/DailyCommandCenter.tsx`
- Create: `components/dashboard/DashboardCard.tsx`
- Create: `components/dashboard/GreetingCard.tsx`
- Create: `components/dashboard/NextActionCard.tsx`
- Create: `components/dashboard/WeatherCard.tsx`
- Create: `components/dashboard/TimelineCard.tsx`
- Create: `components/dashboard/PrioritiesCard.tsx`
- Create: `components/dashboard/WorkoutCard.tsx`
- Create: `components/dashboard/GoalsCard.tsx`
- Create: `components/dashboard/RecentConversationsCard.tsx`
- Create: `components/dashboard/QuickActionsCard.tsx`
- Create: `components/dashboard/SystemSummaryCard.tsx`
- Modify: `app/page.tsx`
- Modify: `app/globals.css`
- Create: `tests/dashboard-ui-contract.test.ts`

**UI behavior:**

- Use the existing CSS custom properties and restrained operations-room aesthetic.
- Do not make the whole page monospace; reserve `--font-data` for data labels.
- Use semantic headings, lists, buttons, links, `time`, and status text.
- Never communicate status by color alone.
- Every card has a stable heading and explicit source state.
- Planned cards are visually quieter than live cards but remain informative.
- Loading uses stable skeleton geometry to avoid layout shifts.
- A failed section keeps its card and offers a relevant recovery action.
- Recent conversation links set the active session and navigate to `/workspace`.
- The refresh button reports busy state and result to assistive technology.

**Do not:**

- Put a chat composer directly on the dashboard.
- Trigger model calls during initial render.
- Add decorative animation that ignores reduced-motion preferences.
- Hide unavailable cards merely to make the dashboard look complete.

---

### Slice 8 — Add capability-aware quick actions

**Objective:** Show only actions that can actually work.

**Files:**

- Create: `lib/dashboard-actions.ts`
- Create: `tests/dashboard-actions.test.ts`
- Integrate: `components/dashboard/QuickActionsCard.tsx`

**Initial real actions:**

- New conversation.
- Continue latest conversation.
- Open Memory.
- Open Gallery when media exists or generation is available.
- Open Metrics.
- Open Golden Bench.
- Open Settings for degraded or unavailable capabilities.
- Open the full Brain map.

Actions for calendar, tasks, goals, workouts, maps, email, music, home control, and voice must remain absent or visibly planned until their underlying capability is implemented.

**Tests:**

- Disabled capability never produces an executable action.
- Planned action cannot masquerade as enabled.
- URLs are internal allowlisted destinations.
- Action ordering is deterministic.

---

### Slice 9 — Preserve the Brain topology as a secondary operational view

**Objective:** Keep the existing topology valuable without making it the first screen.

**Files:**

- Modify: `components/Sidebar.tsx`
- Modify if needed: `app/brain/page.tsx`
- Modify: `components/BrainGraph.tsx`
- Modify: `lib/system-map.ts`
- Modify: `tests/system-map.test.ts`

**Approach:**

- Change the first Console navigation entry from “Brain map” to “Today”.
- Add or preserve a separate “System map” destination.
- Feed the map’s status overlays from the same capability-health contract used by the dashboard.
- Keep static architecture definitions in `lib/system-map.ts`; layer live state separately.
- Do not duplicate health-check implementation in `BrainGraph`.

**Acceptance:** Dashboard and system map cannot disagree because they consume one shared health vocabulary and source.

---

### Slice 10 — Add the PWA shell

**Objective:** Make the command center installable and responsive without claiming offline intelligence.

**Files:**

- Create: `app/manifest.ts`
- Add: `app/icon.png` or approved icon assets
- Modify: `app/layout.tsx`
- Modify: `app/globals.css`
- Create: `tests/pwa-contract.test.ts`

**Behavior:**

- Standalone display mode.
- Appropriate name, short name, theme color, and background color.
- Icons with required sizes and maskable support where practical.
- Safe viewport behavior on iOS and Android.
- Touch targets at least 44×44 CSS pixels.
- No service worker in this phase unless it provides a tested static shell without caching authenticated API responses.
- If offline, show a clear offline state; never show stale private dashboard data as current without a timestamp.

---

### Slice 11 — Accessibility and responsive hardening

**Objective:** Meet the user’s requirement for a readable operational interface across devices.

**Files:**

- Modify: dashboard components and `app/globals.css`
- Add targeted tests under `tests/`

**Required checks:**

- Keyboard-only traversal follows visual order.
- Visible focus on every control.
- Skip link to dashboard content.
- One `h1`, logical section hierarchy, and unique accessible card names.
- Status text announced without excessive live-region noise.
- Weather icons have meaningful text equivalents or are decorative.
- Contrast meets WCAG AA for normal and large text.
- Reduced motion disables nonessential transitions.
- 320 px width without horizontal scrolling.
- Tablet two-column layout without clipped data.
- Desktop layout remains readable at browser zoom of 200%.
- Long location names, session titles, and translated date strings wrap safely.

---

### Slice 12 — Documentation, QA, and release review

**Objective:** Prove the command center is useful and honest before declaring Phase 1 complete.

**Files:**

- Modify: `README.md`
- Modify: `CLAUDE.md`
- Modify: `plan/v3/ROADMAP.md`
- Finalize: `plan/v3/PHASE_1.md`

**Automated verification:**

```bash
npm test
npx tsc --noEmit
npm run build
npm audit --omit=dev --audit-level=moderate
git diff --check
```

**Browser QA matrix:**

- Brave desktop at common laptop width.
- Brave responsive modes at 320, 375, 768, and 1024 px.
- Safari desktop as a fallback browser.
- Light browser zoom and 200% zoom.
- Keyboard-only navigation.
- Screen-reader spot check on headings, status, refresh, and recent conversation links.
- `prefers-reduced-motion: reduce`.
- Every optional integration disconnected.
- Weather live, stale, unavailable, and provider-error states.
- Empty conversation database and many recent conversations.
- Slow API response and aborted refresh.
- Authentication expired during refresh.
- Long session titles and long location labels.
- Offline/network-disconnected state.

**Independent review:**

Request a blocker-focused review covering:

- Contract honesty and source provenance.
- Secret and private-data exposure.
- Accessibility.
- Mobile usability.
- Error and stale-state behavior.
- Duplication between dashboard and existing system APIs.
- Accidental Phase 0, Phase 2, Phase 3, or Phase 4 scope creep.

---

## 9. Source-state behavior by card

| Card | Phase 1 live source | Disconnected behavior |
|---|---|---|
| Greeting | Server time + profile timezone | Use safe server timezone and label it |
| Quote | Curated local quote set | Always available; no network required |
| Weather | Structured Open-Meteo data | Show unavailable/error with location setup link |
| Calendar | No provider in Phase 1 | Show unavailable/planned; no fake events |
| Priorities | No Phase 2 task engine | Show planned and link to start a planning conversation |
| Workout | Preview of known template only | Show planned; no tracked Start action |
| Goals | No Phase 2 goal engine | Show planned and explain dependency |
| Recent conversations | Existing SQLite repository | Empty state with New conversation action |
| Next action | Deterministic local selector | Fall back to New focused conversation |
| Quick actions | Current capability registry | Omit actions that cannot execute |
| System summary | Shared capability-health service | Degrade per capability, not whole page |

---

## 10. Curated quote policy

Create a small local data module, for example `config/quotes.ts` or `lib/quotes.ts`.

Requirements:

- Every quote includes text, author, and a source citation or verifiable publication attribution.
- Avoid unattributed internet quotes and questionable paraphrases.
- Selection is deterministic per local calendar day and timezone.
- No network request or model call is needed.
- Keep the collection small and reviewed rather than scraping a large quote API.
- A future preference may control tone, but Phase 1 should use neutral, constructive language.

---

## 11. Security and privacy requirements

- `/api/dashboard/today` remains authenticated by the existing middleware.
- Use `Cache-Control: private, no-store`.
- Do not render dashboard data into unauthenticated static HTML.
- Do not return transcript bodies for recent conversations.
- Do not return precise location coordinates.
- Do not return provider keys, MCP arguments, environment variable values, filesystem paths, stack traces, or raw external responses.
- Treat weather, MCP, and future calendar responses as untrusted data and bound all text before rendering.
- Escape all text through React; do not use `dangerouslySetInnerHTML`.
- Dashboard links must be internal and allowlisted.
- The read-only dashboard endpoint must not execute consequential tools.
- Never retry a paid model or action call as part of dashboard refresh; Phase 1 should not issue such calls at all.

---

## 12. Performance budget

Initial targets:

- One dashboard API request from the browser.
- No model call during page load.
- No continuous polling.
- At most six recent conversations in the initial payload.
- Bounded hourly weather points.
- Optional sources isolated and time-limited.
- Stable skeleton dimensions to avoid layout shift.
- Dashboard JavaScript should not absorb the heavy interactive Brain graph bundle; the graph remains on its own route.

Measure real production-build output and browser behavior before accepting these targets.

---

## 13. Likely file map

```text
app/
├── page.tsx                         # Daily Command Center entry
├── layout.tsx                       # PWA metadata integration
├── manifest.ts                     # Installable app manifest
└── api/dashboard/today/route.ts     # Typed composed view

components/
├── DailyCommandCenter.tsx
└── dashboard/
    ├── DashboardCard.tsx
    ├── GreetingCard.tsx
    ├── NextActionCard.tsx
    ├── WeatherCard.tsx
    ├── TimelineCard.tsx
    ├── PrioritiesCard.tsx
    ├── WorkoutCard.tsx
    ├── GoalsCard.tsx
    ├── RecentConversationsCard.tsx
    ├── QuickActionsCard.tsx
    └── SystemSummaryCard.tsx

lib/
├── dashboard-contracts.ts
├── dashboard.ts
├── dashboard-actions.ts
├── next-action.ts
├── capability-health.ts
└── weather.ts                       # Structured forecast extraction

tests/
├── dashboard-contracts.test.ts
├── weather-dashboard.test.ts
├── dashboard-conversations.test.ts
├── capability-health.test.ts
├── next-action.test.ts
├── dashboard-actions.test.ts
├── dashboard.test.ts
├── dashboard-route.test.ts
├── dashboard-ui-contract.test.ts
└── pwa-contract.test.ts
```

Exact file splitting may be reduced during implementation when a component has no independent logic. Do not create abstraction-only files merely to match this tree.

---

## 14. Phase 1 acceptance gates

Phase 1 is complete only when all of the following are true:

### Product

- `/` is the Daily Command Center rather than the full topology map.
- It gives a useful next step, weather, recent work, quick actions, and system readiness with no optional integrations connected.
- Calendar, priorities, workout, and goals are honest about their planned or unavailable state.
- A user can continue a recent conversation in one action.
- No dashboard card implies a capability that cannot execute.

### Data integrity

- Every card comes from the validated `TodayView` contract.
- No fabricated life data is shown.
- Stale data is timestamped and labeled.
- One source failure cannot collapse unrelated cards.
- No transcript content or precise coordinates appear in the initial payload.

### UX and accessibility

- No horizontal scrolling at 320 px.
- Keyboard and screen-reader navigation work.
- WCAG AA contrast is met.
- Reduced-motion is honored.
- Empty, loading, planned, unavailable, stale, degraded, and error states are intentionally designed.
- Brave and Safari QA pass.

### Engineering

- `npm test` passes.
- `npx tsc --noEmit` passes.
- `npm run build` passes.
- Dependency audit has no unresolved moderate-or-higher production vulnerability.
- `git diff --check` passes.
- Independent blocker review passes.

---

## 15. Risks and mitigations

### Risk: Phase 1 becomes a mock dashboard

**Mitigation:** Keep every section inside the typed source-state contract. Planned cards must say what is missing and never display sample metrics as real.

### Risk: Dashboard duplicates status logic

**Mitigation:** Extract shared capability-health functions and make existing APIs consume them too.

### Risk: Weather expansion leaks location

**Mitigation:** Keep coordinates server-side and expose only a bounded city/region label.

### Risk: “Next best action” feels arbitrary

**Mitigation:** Use deterministic rules, show the reason and evidence, and avoid claims of objective optimization.

### Risk: Scope drifts into tasks, workouts, or scheduling

**Mitigation:** Those cards remain planned previews until their authoritative V3 phases implement storage and behavior.

### Risk: PWA work caches private responses

**Mitigation:** Do not add an authenticated-data service-worker cache in Phase 1. Use `private, no-store` and an explicit offline state.

### Risk: The visual redesign weakens operational readability

**Mitigation:** Retain the restrained terminal-inspired system, use semantic typography, test at mobile widths and 200% zoom, and independently review accessibility.

---

## 16. Implementation order

Execute in this order:

```text
Contracts
→ structured weather
→ conversation projection
→ capability health
→ next-action rules
→ composed API
→ dashboard shell
→ quick actions
→ system-map integration
→ PWA metadata
→ responsive/accessibility hardening
→ full verification and review
```

Do not begin by styling cards. Lock the data and honesty contracts first so the UI cannot silently become a collection of placeholders and guesses.

---

## 17. Deferred handoff

After Phase 1 is accepted:

- Phase 2 replaces the planned priorities and goals cards with authoritative task/goal data.
- Phase 3 replaces the workout preview with durable workout tracking.
- Phase 4 adds scheduled morning/evening briefings and notifications.
- Phase 5 connects Google Calendar and relevant email data.
- Phase 6 adds maps, travel time, and actual departure guidance.
- Phase 0 can be resumed whenever the user is ready to deploy the proven experience to the local server.

This sequencing allows the user to shape the real first-screen experience locally before taking on production deployment work.
