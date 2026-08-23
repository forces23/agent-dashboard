# Retro-Futuristic Interface Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** Redesign Agent OS as a coherent retro-futuristic personal AI control plane inspired by the two references in `plan/design-styles/`, while preserving readability, current behavior, and the operational trust established in V2 Phase 1.

**Architecture:** Keep the existing Next.js component and route structure. Establish a small visual system in `app/globals.css`, then apply semantic classes to the current inline-styled components in priority order: shell, workspace, signature brain view, then secondary pages. Use original CSS/SVG/canvas motifs derived from the references rather than shipping either reference image as an application background.

**Tech Stack:** Next.js 15, React 19, TypeScript, CSS custom properties, CSS gradients/pseudo-elements, existing Canvas brain visualization, Vitest, browser-based visual QA. No new runtime dependency is required.

---

## 1. Design reading of the references

### Reference A: monochrome geometric system sheet

`plan/design-styles/Screenshot 2026-08-10 at 12.01.35 PM.png`

Reusable ideas:

- Near-black field with thin, high-contrast technical linework.
- Chamfered and clipped panel corners instead of generic rounded rectangles.
- Graph-paper modules, wireframe cubes, crosshairs, corner brackets, segmented bars, and small calibration marks.
- Strong distinction between structural lines and filled controls.
- Modular composition: every shape looks like part of one instrument panel.
- Large quiet areas balanced by dense clusters of telemetry.

Use sparingly:

- Hazard stripes, giant X marks, spirals, warped zebra bands, and random ornamental symbols.
- Pure white everywhere; the product still needs hierarchy and comfortable long-form reading.

### Reference B: neon Y2K/cybernetic element sheet

`plan/design-styles/retrofuturistic-elements-geometric-y2k-element-distorted-grid-wireframe-retro-arcade-virtual-game-neon-rave-80s-cyberpunk-surreal-memphis-future-vector-illustration-wave-mesh-perspective_81894-12859.avif`

Reusable ideas:

- Deep navy rather than pure black.
- Cyan → violet → magenta spectral accents.
- Perspective grids and warped wireframe meshes as low-opacity depth cues.
- Circular scanners, segmented status rings, waveform-like activity indicators, and gradient signal bars.
- Glitch offsets as a transient active/error state—not permanent text treatment.
- Bright accents concentrated around interactive or live system state.

Use sparingly:

- Constant chromatic aberration, full-page scanlines, noisy glitch text, and equally bright neon on every component.
- Game-HUD ornament that does not encode state.
- Large moving backgrounds behind chat text.

## 2. Chosen direction: “Orbital Signal Terminal”

The result should feel like a serious 2090s research console interpreted through late-1980s vector terminals and early-2000s digital graphics—not a cyberpunk game landing page.

The chat should specifically feel like a modern command terminal: a focused transcript viewport, prompt/channel labels, live execution traces, a command-line-style composer, and a restrained streaming cursor. It should borrow the clarity and immediacy of a terminal without forcing long assistant answers into tiny monospace text or pretending normal prose is raw shell output.

### Core visual language

- **Background:** ink navy `#070914`, raised surface `#0D1224`, secondary surface `#11182D`.
- **Primary signal:** electric cyan `#37E7FF`.
- **Core/memory:** ultraviolet `#9B6CFF`.
- **Tools/media:** hot magenta `#FF4FD8`.
- **Agents/warnings:** solar orange `#FF8A4C`.
- **Text:** cool white `#EEF4FF`; secondary text `#8FA3BF`.
- **Structure:** blue-gray lines around `rgba(126, 157, 201, 0.20)`.
- **Geometry:** 0–4px radii for technical controls; 10px only where content such as media benefits from softer containment; one clipped corner per major panel.
- **Typography:** retain a readable grotesk body, a geometric display face, and monospace telemetry. Do not use a novelty sci-fi font for paragraphs.
- **Chat terminal convention:** use monospace for prompt labels, timestamps, model/tool metadata, commands, file paths, status traces, and the composer prefix; keep answer prose in the readable body face.
- **Motion:** restrained scan/pulse/trace effects only for live activity. Every animation must stop under `prefers-reduced-motion`.

### Information hierarchy

1. Warm white content remains dominant.
2. Cyan indicates active/navigation/live connection.
3. Violet indicates memory/routing/core intelligence.
4. Magenta indicates media/tool capability.
5. Orange is reserved for warnings, subscription activity, and destructive actions.
6. Decorative grid lines stay below 10% perceived contrast.

### Explicit non-goals

- No functional changes to chat, routing, memory, auth, MCP, or session persistence.
- No replacement of the dashboard with a marketing homepage.
- No imported UI framework or icon package.
- No direct use of the reference artwork as a wallpaper.
- No illegible all-caps body copy, CRT blur, flickering UI, or permanent glitch effect.

---

## 3. Implementation sequence

### Task 0: Preserve the Phase 1 checkpoint

**Objective:** Prevent the visual redesign from becoming inseparable from the completed security work.

**Precondition:** The current working tree contains the uncommitted V2 Phase 1 implementation plus the reference images. Before implementation, either the user commits/checkpoints Phase 1 or explicitly authorizes continuing on the dirty tree. Hermes must not commit without permission.

**Read-only baseline checks:**

- Run `git status --short` and record the exact starting state.
- Run `npm test`, `npx tsc --noEmit`, and `npm run build`.
- Capture current screenshots at 1440×900 and 390×844 for `/`, `/workspace`, `/metrics`, `/gallery`, `/bench`, `/settings`, and `/login`.
- Record any pre-existing console errors.

**Expected result:** A visual and test baseline exists before styling starts.

### Task 1: Build the visual token and primitive layer

**Objective:** Create one coherent design vocabulary before changing individual pages.

**Files:**

- Modify: `app/globals.css`
- Modify: `app/layout.tsx`
- Optionally create: `components/RetroBackdrop.tsx`
- Test/verify: `tests/` remains behavior-only; use browser screenshots for visual validation.

**Steps:**

1. Add semantic tokens for surfaces, grid, glow, focus, success, warning, danger, cut size, panel shadow, and motion duration while preserving existing token names (`--bg`, `--core`, `--agent`, etc.) for compatibility.
2. Add original, low-opacity background layers: orthogonal grid, one radial ultraviolet bloom, and a subtle bottom perspective-grid fade. Keep all layers `pointer-events: none`.
3. Introduce reusable classes:
   - `.rf-panel` / updated `.panel`
   - `.rf-panel--active`, `.rf-panel--danger`
   - `.rf-kicker`, `.rf-page-title`, `.rf-data`
   - `.rf-button`, `.rf-button--primary`, `.rf-button--ghost`, `.rf-button--danger`
   - `.rf-input`, `.rf-select`, `.rf-textarea`
   - `.rf-chip`, `.rf-status`, `.rf-divider`
   - `.rf-corner-marks`, `.rf-scan-active`
4. Implement clipped/chamfered panels with pseudo-elements or safe `clip-path` wrappers. Do not clip keyboard focus rings.
5. Add global `:focus-visible`, selection, scrollbar, hover, disabled, and autofill states.
6. Ensure `prefers-reduced-motion` disables pulses, scans, shimmer, and animated gradients.
7. Keep the main reading surface free of scanline overlays.

**Visual acceptance:** A temporary primitive gallery or existing pages show clear hierarchy with no unreadable neon-on-neon combinations.

### Task 2: Redesign the application shell and navigation rail

**Objective:** Make the shell immediately read as one retro-futuristic control plane.

**Files:**

- Modify: `components/Sidebar.tsx`
- Modify: `app/layout.tsx`
- Modify: `app/globals.css`

**Steps:**

1. Turn the sidebar into a dark instrument rail with a clipped outer edge, faint grid, top system identity block, and a compact `ONLINE`/lock status line.
2. Add route-aware active navigation using `usePathname`; active entries receive a cyan signal bar and bracketed/filled state rather than only a hover color.
3. Replace decorative emoji in permanent navigation with small CSS/SVG line icons or restrained text glyphs; retain meaningful status color.
4. Restyle session rows as compact channel strips: title, provider label, active trace, and close affordance.
5. Style “+ new” as a primary signal action without making it visually louder than the active session.
6. Make the footer settings/lock area visually distinct as system controls.
7. Add a mobile layout below 800px: compact top rail or horizontally scrollable navigation, accessible session access, and no fixed 100vh sidebar consuming the screen.

**Behavior acceptance:** Navigation, session creation/removal, active-session selection, settings, and logout behave exactly as before.

### Task 3: Redesign the workspace as the primary command deck

**Objective:** Make chat—the product’s primary loop—the strongest and most usable surface.

**Files:**

- Modify: `components/Workspace.tsx`
- Modify: `components/SessionView.tsx`
- Modify: `components/ClaudeChat.tsx`
- Modify: `components/ModelPicker.tsx`
- Modify: `components/CapabilitiesPanel.tsx`
- Modify: `components/Markdown.tsx` only if class hooks are needed
- Modify: `app/globals.css`

**Steps:**

1. Replace the plain header row with a command-deck toolbar:
   - model/router selector as the primary channel selector;
   - provider/API/subscription mode as segmented signal switches;
   - tools, permissions, folder, routing result, and cost as telemetry chips.
2. Convert the message scroller into an inset terminal viewport with corner coordinates, subtle grid edge treatment, and a clear content column.
   - Add a compact terminal title strip such as `AGENT.OS // SESSION CHANNEL` with connection/model state.
   - Use stable channel prompts such as `YOU ›` and `AGENT ›` rather than decorative emoji labels.
   - Give the viewport a subtle inner glow and top/bottom fade, while keeping the reading area flat and high-contrast.
3. Restyle user and assistant messages:
   - assistant: dark technical frame with cyan/violet edge signal;
   - user: compact right-aligned ultraviolet panel, avoiding large saturated fills;
   - metadata: uppercase monospace channel labels with model/category indicators.
4. Present tool/subagent activity as a live event trace with dots/lines, not a loose emoji list. Keep raw text readable and selectable.
   - Format traces like terminal events (`EXEC`, `READ`, `TOOL`, `ROUTE`, `DONE`) with timestamps or sequence marks where useful.
   - Use a restrained blinking block/caret only while output is actively streaming; disable it for reduced motion.
5. Turn the composer into a “command input” dock with a visible prompt glyph, strong focus state, keyboard hint, send/execute signal button, and suggestion menu that uses the same terminal vocabulary.
   - The input should feel like issuing an instruction, but remain a normal multiline textarea with paste, selection, screen-reader labels, and mobile support.
   - Rename the visual action from generic `Send` to `Run` or `Execute` only if usability testing shows the meaning remains obvious; otherwise retain `Send` and style it as the execution control.
6. Restyle `CapabilitiesPanel` as a collapsible systems rack with sections, connection LEDs, counts, and selected insertion feedback.
7. Restyle `ModelPicker` as a searchable channel matrix while retaining keyboard escape/outside-click behavior and all ranking data.
8. Create a purposeful empty state: short orientation, three starter actions, and a subtle wireframe/crosshair motif—no marketing hero.
9. Apply the same structure to both generic agent and Claude subscription branches so they feel like one product.
10. Verify code blocks, long URLs, source lists, images, autocomplete, busy states, errors, and mobile composer behavior.

**Terminal-vibe guardrails:**

- Do not render every answer as green monospace text.
- Do not add fake boot logs, fake typing delays, or decorative command output that could be confused with real tool activity.
- Preserve markdown hierarchy, links, tables, code blocks, citations, generated images, and text selection.
- Keep the transcript visually calmer than the toolbar and live execution trace.

**Behavior acceptance:** Streaming, tool activity, citations, generated images, commands, `@file`, model selection, permissions, folder picking, and session persistence remain unchanged.

### Task 4: Upgrade the signature brain view

**Objective:** Make the homepage the memorable visual centerpiece while increasing its operational meaning.

**Files:**

- Modify: `app/page.tsx`
- Modify: `components/BrainGraph.tsx`
- Modify: `app/globals.css`

**Steps:**

1. Frame the canvas like a navigation/radar instrument using the monochrome reference’s cut corners, corner brackets, coordinate ticks, and small legend rail.
2. Add a very low-opacity perspective grid or warped mesh behind nodes; it must not compete with labels.
3. Change nodes from simple circles to differentiated signal shapes where useful: core ring, provider diamond/ring, agent triangle, tool square. Preserve color semantics and hit targets.
4. Add restrained selected-node detail: crosshair, expanding ring, stronger route traces, and compact metadata readout.
5. Keep pulse animation subtle and stop drift/pulses under reduced motion.
6. Correct or remove stale graph destinations such as `/tools` if they no longer exist; this is navigation correctness, not a feature expansion.
7. Verify canvas sharpness at multiple DPRs and usable click targets on narrow screens.

**Visual acceptance:** The brain reads as a live system map first and retro decoration second.

### Task 5: Apply the system to data and configuration surfaces

**Objective:** Make every page feel designed by the same system without forcing identical layouts.

**Files:**

- Modify: `components/Metrics.tsx`
- Modify: `components/Bench.tsx`
- Modify: `components/Settings.tsx`
- Modify: `components/RoutingSettings.tsx`
- Modify: `components/Gallery.tsx`
- Modify: `app/brain/page.tsx` and its rendered component(s) as needed
- Modify: `app/globals.css`

**Steps:**

1. Add a shared page-header pattern: kicker/system code, title, concise description, right-aligned live status/action.
2. Metrics:
   - style summary cards as telemetry modules;
   - render quota bars as segmented signal bars;
   - preserve number readability and table alignment.
3. Golden Bench:
   - treat the model table as a routing matrix;
   - add sticky/technical headers, status indicators, and horizontal overflow cues;
   - do not over-color every cell.
4. Settings:
   - convert tabs into channel tabs with a clear active trace;
   - standardize forms, radios, toggles, server status LEDs, and destructive actions;
   - maintain obvious focus and labels.
5. Gallery:
   - frame media as archive cartridges/contact sheets;
   - add clipped metadata strips while letting artwork stay visually dominant;
   - restyle the lightbox as a dark inspection bay.
6. Memory/brain detail page:
   - use note cards, backlinks, and graph controls as structured knowledge modules rather than decorative neon blocks.
7. Ensure empty/loading/error states share the same visual language.

### Task 6: Redesign the authentication surface

**Objective:** Make login feel native to the control plane without weakening its security clarity.

**Files:**

- Modify: `app/login/page.tsx`
- Modify: `app/globals.css`

**Steps:**

1. Use a full-screen low-motion grid and a single centered access terminal.
2. Add a compact identity header, “secure channel” status, token field, unlock action, and setup-error state.
3. Keep password-manager compatibility, visible labels, keyboard submit, and clear failure messaging.
4. Do not expose or echo the configured token.
5. Verify that malicious `next` parameters still resolve safely to `/workspace`.

### Task 7: Responsive and accessibility hardening

**Objective:** Ensure the aesthetic does not lower usability.

**Files:**

- Modify: `app/globals.css`
- Modify component files above only where semantic markup/ARIA is required.

**Steps:**

1. Validate at 1440×900, 1024×768, 768×1024, and 390×844.
2. Maintain at least WCAG AA contrast for body text, metadata, controls, and focus indicators.
3. Test keyboard navigation through sidebar, model picker, chat toolbar, composer, settings tabs/forms, gallery lightbox, and login.
4. Ensure color is never the sole state indicator; pair LEDs with text/shape.
5. Use minimum comfortable hit areas for primary mobile controls.
6. Respect reduced motion and avoid flashing/glitch animation.
7. Confirm long model IDs, URLs, code blocks, folder paths, and tables cannot widen the shell.
8. Keep native semantic elements wherever possible; decorative SVG/CSS elements must be `aria-hidden`.

### Task 8: Final visual QA and regression verification

**Objective:** Prove the redesign is coherent and behavior-preserving.

**Verification commands:**

```bash
npm test
npx tsc --noEmit
npm run build
npm audit --omit=dev --audit-level=moderate
git diff --check
```

**Browser verification:**

1. Start the app locally and inspect every route with browser screenshots.
2. Compare baseline and final screenshots at desktop and mobile widths.
3. Check browser console for React, hydration, image, and accessibility errors.
4. Exercise:
   - create/open/delete sessions;
   - generic and subscription chat toolbars;
   - model picker and command/file suggestions;
   - capabilities panel;
   - brain selection/navigation;
   - metrics and bench tables;
   - settings tabs/forms;
   - gallery lightbox;
   - login/logout.
5. Inspect motion under both normal and reduced-motion settings.
6. Confirm no reference image was copied into runtime UI and no secrets/config values appear in screenshots or diffs.

**Expected result:** All automated checks pass, no console errors appear, all primary interactions work, and the screenshots show one coherent retro-futuristic control plane rather than a collection of themed widgets.

---

## 4. Files likely to change

Primary:

- `app/globals.css`
- `app/layout.tsx`
- `app/page.tsx`
- `app/login/page.tsx`
- `components/Sidebar.tsx`
- `components/Workspace.tsx`
- `components/SessionView.tsx`
- `components/ClaudeChat.tsx`
- `components/ModelPicker.tsx`
- `components/CapabilitiesPanel.tsx`
- `components/BrainGraph.tsx`

Secondary:

- `components/Metrics.tsx`
- `components/Bench.tsx`
- `components/Settings.tsx`
- `components/RoutingSettings.tsx`
- `components/Gallery.tsx`
- Brain/memory rendering components discovered during implementation
- Optional new `components/RetroBackdrop.tsx` or a small `components/ui/` primitive folder if duplication appears

Not expected to change:

- Agent/provider/runtime logic
- API contracts
- Security middleware and auth rules
- Vault format
- Routing configuration

## 5. Risks and tradeoffs

- **Inline-style migration:** Many components hard-code radii, colors, and spacing. A convincing redesign requires adding classes or extracting repeated style primitives; global variables alone will not be enough.
- **Visual overload:** The references are element sheets, not application screens. Applying every motif would create noise. The plan concentrates spectacle in the shell, brain, and live activity while keeping reading surfaces calm.
- **Performance:** Large blurred layers and continuously animated meshes can be expensive. Prefer CSS gradients, one canvas, opacity/transform animation, and static pseudo-elements.
- **Accessibility:** Neon accents can fail contrast on navy. Warm/cool white remains the content color; neon is primarily a border/status color.
- **Responsive complexity:** A fixed 220px mission-control rail does not translate directly to mobile. Mobile navigation needs an intentional alternative, not merely a one-column media query.
- **Dirty working tree:** Phase 1 and design references are currently uncommitted. Implementation must preserve that work and avoid accidental cleanup or broad reformatting.

## 6. Decisions requested before implementation

1. Approve or adjust the “Orbital Signal Terminal” direction.
2. Confirm whether the redesign should cover every page in one implementation pass (recommended) or start with shell + workspace + brain only.
3. Decide whether to checkpoint/commit V2 Phase 1 before styling. Hermes will not commit unless explicitly asked.
4. Confirm whether the two reference images should remain planning references only (recommended) rather than appear directly in the UI.
