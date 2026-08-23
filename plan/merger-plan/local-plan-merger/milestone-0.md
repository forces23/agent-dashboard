# Milestone 0 - Protect Current Work and Establish a Clean Baseline

> **For Hermes:** Execute this milestone task-by-task. Do not begin Milestone 1 until every required completion item at the end is checked.

**Goal:** Protect the existing Agent OS work, establish a trustworthy baseline, move the local project to approved stable/LTS dependencies, and leave a reproducible starting point for the merger.

**Architecture:** This milestone changes no assistant architecture and adds no PA1, PA2, NOVA, Hermes adapter, voice, tool, or FastAPI feature. It protects the current repositories, fixes baseline failures using TDD, verifies secret/generated-file boundaries, and upgrades one compatibility layer at a time with rollback points.

**Primary workspace:** `/Users/shadowcoder/Workspace/GitHubRepos/Projects/agent-os-dashboard`

**Parent plan:** `plan/merger-plan/LOCAL_PERSONAL_ASSISTANT_MERGER_PLAN.md`

---

## 1. Milestone outcome

At completion:

- Existing Agent OS work is reviewed and safely checkpointed without losing unrelated changes.
- Agent OS tests, TypeScript checks, production build, dependency audit, and whitespace checks pass.
- The project uses the latest approved stable/LTS baseline that passes compatibility gates.
- No nightly, canary, preview, experimental, alpha, beta, or release-candidate dependency is accepted accidentally.
- Hermes is updated through its supported update path only after its local carried changes and backup state are reviewed.
- PA1, PA2, and NOVA remain reference repositories; their obsolete shells are not repaired in this milestone.
- No credential, personal database, raw audio, generated speech, cache, or build artifact is staged.
- A human-readable Milestone 0 results record exists.

## 2. Scope

### Included

- Read-only repository and environment inventory.
- Protection/checkpoint decision for the dirty Agent OS tree.
- Baseline test/build/security commands.
- TDD repair of baseline failures required for a green starting point.
- `.gitignore` and placeholder-only environment-template review.
- Stable/LTS dependency audit and staged upgrades.
- Hermes update readiness, backup, update, and health verification.
- Python 3.14 compatibility smoke check for the future MCP-first PA-tools package.
- Documentation of selected versions, commands, failures, fallbacks, and evidence.

### Not included

- Agent OS-to-Hermes adapter implementation.
- PA2 tool extraction or an MCP server.
- FastAPI or a direct Uvicorn dependency/process. Python MCP's transitive Uvicorn package is allowed only as dormant transport support.
- Voice, speech recognition, speech synthesis, wake word, or NOVA UI work.
- Weather, Places, Routes, Spotify, Discord, Home Assistant, or scheduling.
- Multi-user schema changes.
- Proxmox, Docker, Cloudflare, backup infrastructure, or deployment.
- Repairing PA1, PA2, or NOVA legacy test suites.

## 3. Safety rules

1. Do not revert, reset, stash, switch branches, bulk-format, or overwrite the current Agent OS changes before they are reviewed.
2. Do not stage all files with `git add .` or `git add -A`.
3. Do not commit `.env`, `.mcp.json`, Hermes auth/config state, `data/*`, SQLite `-wal`/`-shm` files, `public/media/*`, `.next`, `node_modules`, Python environments, caches, raw audio, generated speech, or `tsconfig.tsbuildinfo`.
4. Do not print or inspect legacy secret values from PA1, PA2, or NOVA.
5. Do not run NOVA's backend with a valid AWS profile; its legacy initialization can print frozen credentials.
6. Do not run PA2 provider calls with legacy credentials.
7. Do not edit generated files or `CHANGELOG.md`.
8. Do not add AI attribution to commits.
9. Every bug fix or behavior change follows RED-GREEN-REFACTOR. A test must fail for the expected reason before production code changes.
10. Dependency upgrades happen in isolated, reviewable groups. Run all gates after each group before proceeding.
11. Do not select prerelease package tags or use `--pre` without explicit user approval.
12. FastAPI and a Uvicorn application service remain deferred. Milestone 0 may test Python/package compatibility in a temporary directory, including Python MCP's transitive Uvicorn package, but it must not create the PA-tools application or start an HTTP listener.

## 4. Repositories to inventory

| Source | Path | Milestone 0 treatment |
|---|---|---|
| Agent OS | `/Users/shadowcoder/Workspace/GitHubRepos/Projects/agent-os-dashboard` | Active workspace; protect, test, and upgrade |
| PA1 | `/Users/shadowcoder/Workspace/GitHubRepos/Projects/personal_assistant/Personal_Assistant` | Record status only |
| PA2 | `/Users/shadowcoder/Workspace/GitHubRepos/Projects/personal_assistant/Personal_Assistant_v2` | Record status only; do not read tracked `.env` values |
| NOVA | `/Users/shadowcoder/Workspace/GitHubRepos/Projects/NOVA-Chatbot` | Record status only; do not invoke AWS backend |
| Hermes source/install | `/Users/shadowcoder/.hermes/hermes-agent` | Review local carried changes before supported update |

## 5. Evidence file

During execution, create:

```text
plan/merger-plan/local-plan-merger/milestone-0-results.md
```

It must record:

- Start and completion date/time.
- Branch and concise status for each source repository.
- Agent OS dirty-tree review and checkpoint decision.
- Baseline command, exit code, and short result.
- Each failing test's exact name and root cause.
- RED and GREEN command results for every behavior fix.
- Installed and selected stable versions.
- Dependency-upgrade groups and verification results.
- Any fallback version, exact incompatibility, upstream reference, and recheck condition.
- Hermes pre-update state, backup/update outcome, and post-update health.
- Final completion-checklist evidence.

Do not paste secrets, full environment files, auth tokens, unrestricted logs, or large raw command dumps into the results file.

---

# Execution plan

## Task 0.1 - Record repository state without changing it

**Objective:** Establish exactly what exists before protection, fixes, or upgrades.

**Files:**

- Create during execution: `plan/merger-plan/local-plan-merger/milestone-0-results.md`
- Do not modify source files in this task.

### Steps

1. In each source repository, run:

   ```bash
   git status --short --branch
   git remote -v
   git log -5 --oneline --decorate
   ```

2. In Agent OS, additionally run:

   ```bash
   git diff --stat
   git diff --name-status
   git diff --check
   git ls-files --others --exclude-standard
   ```

3. Record only branch names, file paths, counts, and concise observations in the results file.
4. Do not open `.env`, auth files, databases, generated media, or other secret-bearing state.
5. Mark each Agent OS change as one of:
   - active v3/v4 application work;
   - merger planning/documentation;
   - generated/private state that must remain untracked;
   - unknown and requiring user review.

### Gate

- Every source repository has a recorded status.
- The Agent OS change set has been classified without modifying it.
- Unknown files are resolved with the user before checkpointing.

## Task 0.2 - Protect the current Agent OS work

**Objective:** Create an intentional rollback point without staging secrets or unrelated artifacts.

**Files:**

- Review all currently modified/untracked Agent OS paths.
- Modify no application behavior.

### Steps

1. Present the classified Agent OS changes to the user in manageable groups.
2. Ask for approval of the exact checkpoint scope before staging or committing.
3. If the user approves a checkpoint commit:
   - stage explicit approved paths only;
   - inspect `git diff --cached --stat` and `git diff --cached --check`;
   - scan staged content for credential patterns without printing matched values;
   - verify no forbidden generated/private path is staged;
   - commit with a plain human-readable message and no AI attribution.
4. If the user does not approve a commit, use an approved alternative such as a dedicated working branch or external patch only after explaining its effect. Do not silently stash.
5. Re-run `git status --short --branch` and record the resulting protection method.

### Gate

- A reviewed rollback/checkpoint method exists.
- No user work was discarded.
- No forbidden artifact or credential is staged.
- The working branch and restoration procedure are recorded.

## Task 0.3 - Verify repository ignore and environment boundaries

**Objective:** Prevent generated state and secrets from entering the merger baseline.

**Files:**

- Review: `.gitignore`
- Review/modify only if required: `.env.example`
- Do not read or modify: `.env`

### Required ignore coverage

- `.env` and local variants, while preserving safe example templates.
- `.next/`, `node_modules/`, and `tsconfig.tsbuildinfo`.
- Python `.venv/`, `__pycache__/`, `.pytest_cache/`, `.mypy_cache/`, and Ruff cache.
- SQLite development files, including `-wal` and `-shm` companions, while preserving intentional `.gitkeep` files.
- Raw audio and generated speech output.
- Temporary provider/tool responses and local logs.
- Generated media under the repository's protected paths.

### Steps

1. Write a failing safety test first if ignore behavior is enforced programmatically; otherwise treat the ignore-file edit as the configuration exception to TDD and verify it directly.
2. Use `git check-ignore -v <safe-test-path>` for representative generated paths.
3. Review `.env.example` names and comments without copying values from `.env` or legacy repositories.
4. Ensure the template contains placeholders only and clearly marks optional providers.
5. Run:

   ```bash
   git status --short
   git diff --check
   ```

### Gate

- Representative private/generated paths are ignored.
- `.env.example` contains no usable credential.
- Existing Agent OS security defaults are not weakened.

## Task 0.4 - Capture the pre-upgrade Agent OS baseline

**Objective:** Produce a reproducible baseline before dependency changes.

**Files:**

- Modify no source files unless Task 0.5 confirms a baseline defect using TDD.

### Commands

Run separately so one failure does not hide later results:

```bash
node --version
npm --version
npm test
npx tsc --noEmit
npm run build
npm audit --omit=dev --audit-level=moderate
git diff --check
```

Record each command's exit code and concise result.

### Gate

- Every command ran independently.
- Every failure has an exact failing test, compiler diagnostic, build diagnostic, audit advisory, or whitespace path recorded.
- No failure is guessed from a combined `&&` command.

## Task 0.5 - Repair baseline behavior failures with TDD

**Objective:** Make the existing Agent OS baseline green before version upgrades.

**Likely initial focus:** `tests/claude-route.test.ts`, where earlier inspection observed a `400` versus `403` contract disagreement for a leading-dash session handle. Reproduce it; do not assume it still exists.

**Possible files:**

- Test: `tests/claude-route.test.ts`
- Modify only after RED: `app/api/claude/route.ts` or the narrow validation helper selected by root-cause analysis

### RED-GREEN-REFACTOR sequence for each failure

1. Run the focused test and reproduce the failure:

   ```bash
   npm test -- tests/claude-route.test.ts
   ```

2. Determine the intended security contract from existing validation and route conventions.
3. Add or adjust one narrow behavior test.
4. Run it and confirm it fails for the expected behavioral reason, not a syntax/setup error.
5. Make the smallest production change that satisfies the contract.
6. Run the focused test and confirm GREEN.
7. Run the complete Agent OS suite, typecheck, and build.
8. Refactor only while the tests remain green.
9. Record RED and GREEN evidence in the results file.

Do not weaken authentication, same-origin checks, filesystem containment, argument validation, or permission boundaries merely to satisfy an old test expectation.

### Gate

```bash
npm test
npx tsc --noEmit
npm run build
```

All must pass before dependency upgrades begin.

## Task 0.6 - Re-audit stable versions immediately before upgrading

**Objective:** Avoid stale plan versions and exclude prereleases.

### Version policy

- Node.js: latest Active LTS, not Current, nightly, or EOL.
- npm packages: registry `latest` only, never `next`, `canary`, `preview`, `experimental`, `beta`, or `rc`.
- Python: latest final bugfix release, not a pre-release.
- PyPI packages: final releases only; never use `--pre`.
- Hermes: latest non-draft, non-prerelease supported release.

### Audited targets from the parent plan

These are comparison points, not permission to skip the live re-audit:

- Node.js `24.19.0` LTS.
- Next.js `16.3.2`.
- React and React DOM `19.2.8`.
- TypeScript `7.0.2`.
- Zod `4.4.3`.
- Highlight.js `11.12.0` with existing `rehype-highlight`.
- Vitest `4.1.11`.
- Hermes Agent `0.20.5` (`v2026.8.19`).
- Python `3.14.7`, with documented temporary fallback to `3.13.15` only after a verified incompatibility.

### Steps

1. Query official release pages and registry `latest` tags.
2. Record the audit date, sources, selected versions, and rejected prerelease tags.
3. Compare selected versions with `package.json`, `package-lock.json`, `npm ls --depth=0`, `node --version`, and `hermes --version`.
4. Do not edit dependency files in this task.

### Gate

- Every intended upgrade has a stable source and selected version.
- No selected version is nightly, canary, preview, experimental, alpha, beta, or RC.
- Major-version changes are identified before installation.

## Task 0.7 - Establish the Node.js LTS baseline

**Objective:** Run the existing green project under the selected Active LTS Node.js release.

**Files:**

- Create: `.node-version`
- Modify after verification: `package.json` engine requirement
- Lockfile should not change solely from switching the runtime.

### Steps

1. Install/select the approved Node.js Active LTS using an approved macOS installation method. No Node version manager is currently assumed.
2. Confirm:

   ```bash
   node --version
   npm --version
   ```

3. Create `.node-version` containing only the selected stable Node version.
4. Run the existing green gates before changing package versions:

   ```bash
   npm test
   npx tsc --noEmit
   npm run build
   ```

5. After they pass, update `package.json` engines to express the supported LTS baseline without permitting an unsupported old runtime.
6. Re-run all gates and `git diff --check`.

### Gate

- The selected Active LTS runtime is reproducible from `.node-version`.
- Tests, typecheck, and build pass under it.
- The lockfile contains no accidental dependency changes from this task.

## Task 0.8 - Upgrade Next.js and React as one compatibility group

**Objective:** Move the application framework/runtime to their audited stable releases without mixing in TypeScript or unrelated dependency changes.

**Files:**

- Modify: `package.json`
- Modify: `package-lock.json`
- Modify application/tests only when a failing compatibility test demonstrates the need.

### Steps

1. Start from the green Node LTS baseline.
2. Review the official stable Next.js migration guidance for the selected major.
3. Update only Next.js, React, React DOM, and required matching type packages.
4. Run focused route, rendering, session, persistence, and security tests.
5. Run:

   ```bash
   npm test
   npx tsc --noEmit
   npm run build
   npm audit --omit=dev --audit-level=moderate
   git diff --check
   ```

6. For any compatibility break:
   - reproduce with a focused failing test;
   - verify RED;
   - implement the minimum fix;
   - verify GREEN and the full suite.
7. Inspect the lockfile for prerelease versions and unrelated major changes.
8. Record upgrade results before continuing.

### Gate

- Framework and React versions are final stable releases.
- All required checks pass.
- No existing approved Agent OS behavior was intentionally removed.

## Task 0.9 - Upgrade TypeScript separately

**Objective:** Isolate compiler migration from framework migration.

**Files:**

- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `tsconfig.json` only if the stable compiler requires an intentional reviewed change
- Modify typed code only after a focused failing compiler/test case exists

### Steps

1. Upgrade TypeScript to the audited stable release without changing unrelated packages.
2. Run `npx tsc --noEmit` first and record every new diagnostic.
3. Address one diagnostic category at a time with the smallest safe change.
4. Preserve strict mode and existing security/contract types.
5. Run the full suite and production build.
6. Inspect the lockfile and diff.

### Gate

```bash
npm test
npx tsc --noEmit
npm run build
git diff --check
```

All pass with no weakening of strictness.

## Task 0.10 - Apply stable patch upgrades and prepare E2E dependencies

**Objective:** Finish low-risk stable updates without changing highlighting architecture.

**Files:**

- Modify: `package.json`
- Modify: `package-lock.json`

### Decisions

- Keep `highlight.js` plus `rehype-highlight`; do not migrate to Shiki during Milestone 0.
- Upgrade Highlight.js only to the selected stable patch.
- Upgrade Vitest only to the selected stable release.
- Add Playwright and `@axe-core/playwright` only if the first Milestone 0 browser smoke test is being implemented now; otherwise defer installation until the milestone that adds E2E tests.

### Steps

1. Update one small dependency group at a time.
2. Run focused Markdown/code-rendering tests after Highlight.js changes.
3. Run all Vitest tests after the Vitest upgrade.
4. Run typecheck, build, audit, and whitespace checks.
5. Verify code blocks render in the actual Agent OS browser UI without raw HTML support.

### Gate

- Existing Markdown and syntax highlighting remain functional.
- No unnecessary replacement library was added.
- All automated gates pass.

## Task 0.11 - Check lockfiles for prerelease or unapproved packages

**Objective:** Prove the baseline uses final releases.

### Steps

1. Inspect direct dependency versions with:

   ```bash
   npm ls --depth=0
   npm outdated || true
   ```

2. Programmatically inspect `package-lock.json` versions for semantic-version prerelease suffixes.
3. Distinguish true prerelease versions from ordinary package names containing hyphens.
4. If a transitive prerelease appears:
   - identify which direct package introduced it;
   - determine whether it is required by a stable upstream release;
   - document and ask for approval before accepting it.
5. Run `npm audit --omit=dev --audit-level=moderate`.

### Gate

- No unapproved prerelease version remains.
- No unresolved moderate-or-higher production audit issue remains unless explicitly documented and approved with mitigation.

## Task 0.12 - Update Hermes safely

**Objective:** Move Hermes to the selected supported stable release without losing local state or carried source changes.

**Files/state to protect:**

- `/Users/shadowcoder/.hermes/hermes-agent`
- Active profile configuration, memory, skills, sessions, OAuth state, and gateway settings

### Steps

1. Record:

   ```bash
   hermes --version
   hermes doctor
   hermes gateway status
   hermes update --check
   git -C /Users/shadowcoder/.hermes/hermes-agent status --short --branch
   ```

2. Review any carried/local Hermes source change before updating. Do not discard or silently auto-stash an unexplained change.
3. Stop active Hermes gateway/desktop processes through supported commands if the updater requires it.
4. Use the supported updater with backup enabled:

   ```bash
   hermes update --backup
   ```

5. Do not use `--no-backup`, `--force`, or `--force-venv` for this normal update.
6. Verify after update:

   ```bash
   hermes --version
   hermes doctor
   hermes gateway status
   hermes mcp list
   ```

7. Reconfirm OpenAI Codex authentication without printing tokens.
8. Start the gateway only if needed for a bounded smoke test, verify readiness, then stop it if Milestone 0 does not require it to remain running.
9. Record the backup location/identifier and update outcome without copying secrets.

### Gate

- Hermes is on the selected stable release or a documented supported fallback.
- Doctor is healthy.
- Authentication remains usable.
- No local carried change or profile state was lost.
- Gateway and MCP status are understood.

## Task 0.13 - Smoke-check the future Python tool runtime without scaffolding it

**Objective:** Validate that the selected final Python line can support the planned MCP-first package before Milestone 3.

**Files:**

- Do not create `backend/` in the repository during this task.
- Use a temporary directory outside the repository and remove it after recording results.

### Steps

1. Verify `uv` and query the selected stable Python version.
2. Create a temporary `uv` environment using Python 3.14.
3. Install only the audited final versions needed for the MCP-first compatibility smoke check:
   - Pydantic and `pydantic-settings`;
   - HTTPX;
   - Python MCP/FastMCP;
   - pytest, Ruff, and mypy.
4. Do not install FastAPI or add Uvicorn directly. Record whether Python MCP installs Uvicorn transitively; do not configure or run it.
5. Verify imports, a minimal MCP server initialization, and package metadata.
6. Remove the temporary environment after recording results.
7. If a verified Python 3.14 incompatibility occurs, repeat with Python 3.13 and document:
   - exact failing package/version;
   - exact error;
   - upstream reference if available;
   - temporary fallback version;
   - condition/date for rechecking Python 3.14.

### Gate

- The future MCP-first runtime is feasible on Python 3.14, or the Python 3.13 fallback is fully justified.
- No FastAPI or direct Uvicorn dependency/process was introduced; any transitive Uvicorn package from Python MCP is documented and remains unused by the stdio path.
- No repository application code was scaffolded prematurely.

## Task 0.14 - Run the complete final baseline

**Objective:** Prove the upgraded baseline is ready for Milestone 1.

### Agent OS gates

```bash
npm test
npx tsc --noEmit
npm run build
npm audit --omit=dev --audit-level=moderate
git diff --check
git status --short --branch
```

### Hermes gates

```bash
hermes --version
hermes doctor
hermes gateway status
hermes mcp list
```

### Manual smoke checks

1. Start Agent OS on `127.0.0.1:3000`.
2. Open the current UI in Brave.
3. Confirm login behavior, navigation, existing chat path, session surfaces, Markdown/code rendering, and major structured-data surfaces still load.
4. Check the browser console for new errors.
5. Stop the server cleanly.
6. Do not exercise PA1, PA2, NOVA, FastAPI, or future merger features.

### Final review

1. Review `git diff --stat`, `git diff --check`, and staged files.
2. Confirm generated/private artifacts remain untracked or ignored.
3. Finish `milestone-0-results.md` with the selected baseline and evidence.
4. Present the results and unresolved exceptions to the user.
5. Do not begin Milestone 1 until the user accepts the Milestone 0 result.

---

# Milestone 0 completion checklist

## Repository protection

- [x] Agent OS branch, remote, recent commits, modified files, and untracked files are recorded.
- [x] PA1 repository status is recorded without repairing its legacy shell.
- [x] PA2 repository status is recorded without reading or printing tracked secret values.
- [x] NOVA repository status is recorded without invoking its AWS backend.
- [x] Hermes source/install status and carried local changes are recorded.
- [x] Every Agent OS change is classified as active work, merger planning, generated/private state, or user-reviewed unknown work.
- [x] The user approved the exact checkpoint/protection method.
- [x] A reviewed rollback point exists and its restoration procedure is documented.
- [x] No existing user work was discarded, reset, overwritten, or silently stashed.

## Secret and generated-file safety

- [x] `.gitignore` covers environment files, build output, caches, Python environments, SQLite companions, raw audio, and generated speech/media.
- [x] Representative ignored paths were verified with `git check-ignore -v`.
- [x] `.env.example` contains placeholders only and no usable credential.
- [x] No `.env`, auth state, database, raw audio, generated speech, cache, or build artifact is staged.
- [x] Staged-content secret scanning completed without exposing matched values.
- [x] No generated file was manually edited and no `CHANGELOG.md` was edited; required Next.js 16 declaration/config updates were framework-generated and reviewed.
- [x] No commit contains AI attribution.

## Pre-upgrade baseline

- [x] `node --version` and `npm --version` are recorded.
- [x] `npm test` was run independently and its result recorded.
- [x] `npx tsc --noEmit` was run independently and its result recorded.
- [x] `npm run build` was run independently and its result recorded.
- [x] `npm audit --omit=dev --audit-level=moderate` was run and reviewed.
- [x] `git diff --check` passes.
- [x] Every baseline behavior failure was reproduced with an exact focused test.
- [x] Every behavior fix has recorded RED evidence before production code changed.
- [x] Every behavior fix has recorded GREEN evidence afterward.
- [x] The full tests, typecheck, and build passed before dependency upgrades began.

## Stable dependency baseline

- [x] Stable versions were re-audited immediately before installation.
- [x] Node.js uses the selected Active LTS release rather than Current/nightly/EOL.
- [x] `.node-version` records the selected Node.js version.
- [x] `package.json` engines reflect the tested supported baseline.
- [x] Next.js is on the selected final stable release and its migration gates pass.
- [x] React and React DOM are on matching selected final stable releases.
- [x] TypeScript is on the selected final stable release and strict checks pass.
- [x] Zod remains on an approved final stable release.
- [x] Highlight.js and `rehype-highlight` remain the selected simple highlighting path.
- [x] Vitest is on an approved final stable release.
- [x] Playwright/axe were either added for an implemented E2E test or explicitly deferred without unnecessary installation.
- [x] `package-lock.json` contains no unapproved prerelease resolution.
- [x] No npm `next`, canary, preview, experimental, alpha, beta, or RC tag was selected.
- [x] No unresolved moderate-or-higher production audit issue remains without an approved documented exception.
- [x] Any compatibility fallback includes the exact blocker and recheck condition.

## Hermes baseline

- [x] `hermes update --check` was reviewed before updating.
- [x] Hermes local/carried source changes were understood and protected.
- [x] Hermes pre-update backup completed.
- [x] Hermes was updated through the supported stable update path without force flags.
- [x] `hermes --version` reports the selected stable version or documented supported fallback.
- [x] `hermes doctor` confirms core health; its upstream build-tool advisories are documented with owner, impact, and follow-up.
- [x] OpenAI Codex authentication remains usable without exposing tokens.
- [x] Gateway status is understood and a bounded readiness check passed if started.
- [x] `hermes mcp list` works.
- [x] No Hermes profile, skill, memory, session, configuration, or auth state was lost.

## Future Python/MCP compatibility

- [x] The selected final Python 3.14 release was tested in a temporary `uv` environment.
- [x] Pydantic, settings, HTTPX, MCP/FastMCP, pytest, Ruff, and mypy final releases installed/imported successfully, or a precise fallback is documented.
- [x] Minimal MCP initialization succeeded in the temporary compatibility check.
- [x] FastAPI was not installed; Uvicorn was not added directly or run, and Python MCP's transitive Uvicorn package is documented as dormant and outside the required process topology.
- [x] No repository `backend/` application was scaffolded prematurely.
- [x] The temporary environment was removed after results were recorded.

## Final acceptance

- [x] Final `npm test` passes with zero failing tests.
- [x] Final `npx tsc --noEmit` passes.
- [x] Final `npm run build` passes.
- [x] Final production dependency audit passes or has an explicitly approved documented exception.
- [x] Final `git diff --check` passes.
- [x] Brave manual smoke testing found no blocking regression.
- [x] Browser console inspection found no new unexplained error.
- [x] Existing approved Agent OS behavior remains available.
- [x] `milestone-0-results.md` contains concise evidence for every required gate.
- [ ] The user reviewed and accepted the Milestone 0 results.
- [x] Milestone 1 has not started before every required item above is checked.
