# Merger Plan Phase-Entry Questions

This questionnaire supplements `PERSONAL_ASSISTANT_HERMES_AGENT_OS_MERGER_PLAN.md`.

Its purpose is to resolve decisions that are expensive or dangerous to discover halfway through a phase. Answer the **global questions first**, then answer each phase section before that phase begins. Short answers are acceptable. Use `Unknown - investigate during phase` when a question genuinely requires a spike, but do not leave a blocking decision implicit.

> **Home-server context imported:** Answers that reference Proxmox, VM layout, Cloudflare, WARP, storage, backups, Uptime Kuma, Discord alerts, or Bitwarden were derived from the documents in `/Users/shadowcoder/Workspace/GitHubRepos/HomeServer/Documentation`. They describe the documented setup, not a fresh live-server inspection. Any answer marked for inspection or confirmation must be verified against the running server before implementation.

> **Current scope decision:** Server deployment is deferred. Build and validate the merged assistant locally on the Mac first. Proxmox sizing, `jarvis-vm`, Cloudflare publication, production systemd services, and production backups are future deployment work and do not need to be answered or implemented now. Revisit those sections only after the local development version behaves the way the user wants.

## How to answer

Replace each answer placeholder:

```text
Answer:
```

with your response. If you want the recommended default, write:

```text
Answer: Use recommended default.
```

Priority labels:

- **BLOCKER** - implementation should not begin without an answer or an explicitly approved spike.
- **IMPORTANT** - a default can be used, but the choice affects architecture, security, cost, or migration.
- **LATER** - safe to defer until the named phase.

---

# A. Global questions - answer before Phase 0

## A1. Product boundary and success

1. **[BLOCKER] Is this assistant strictly for one person, or must it eventually support multiple household members/users with isolated identity, memory, permissions, and conversation history?**

   Answer: it should support multiple users. account creation and deletion should be available so there will be a login page as soon as you access the url. except on the home devices like a raspberry pi that should be where the something should happen so on you can sign in to a persons account or setup a family. either through the appliction when logged in maybe you can add the device to your account.
2. **[BLOCKER] Which clients are required for the first useful release?** Choose all that apply: Agent OS web/PWA, Discord, phone browser, desktop browser, voice device, Home Assistant UI, or another client.

   Answer:Agent OS web/PWA, Discord, phone browser, desktop browser
3. **[IMPORTANT] What are the three workflows that would make the merger successful for you in daily use?** Rank them.

   Answer:

   1. Daily planning and morning briefing

   • Trigger: Automatically at 7:00 AM or when I ask, "What's my day?"
   • Client: Agent OS PWA and spoken output on my phone.
   • Behavior: Summarize weather, calendar, important tasks, goals,

   workout plans, reminders, and relevant travel times.

   • Systems: Hermes cron, Agent OS life data, weather, maps, and

   optionally calendar.

   • Approval: Read-only, so no approval is required.
   • Success: I receive one concise, accurate briefing without

   duplicate notifications.
   2. Continuous personal assistant conversations
   • Trigger: I start a conversation from the dashboard, Discord,

   or voice.

   • Client: Agent OS PWA, Discord, and eventually a voice device.
   • Behavior: Continue the same conversation with relevant memory

   regardless of which client I use.

   • Systems: Hermes sessions and memory, Agent OS dashboard, and

   Discord gateway.

   • Approval: Normal conversation requires no approval. Actions

   still follow the approval policy.

   • Success: I can begin on my computer and continue on my phone

   without repeating context.
   3. When I ask how to get somewhere, the assistant resolves the place, calculates the route and departure time, and reminds me when it is time to leave.
   4. i want to say play my focus playlist on spotify on my speaker and it will play the playlist on the speaker.
4. **[IMPORTANT] Which current Agent OS features are non-negotiable and must not regress during the merger?**

   Answer: Before choosing, inventory the current Agent OS features and present
   them to me as Keep, Replace, Improve, or Remove. Until I approve that
   inventory, preserve all working user-facing behavior and security
   controls.
5. **[IMPORTANT] Is the first release a private personal prototype, a production-quality home service, or something intended for other users later?**

   Answer: it is the private personal prototype but should have all the security of the production since it will be on my home server and will be accessed by 2 people.
6. **[IMPORTANT] What measurable success criteria should be used?** Examples: response latency, uptime, task completion rate, number of useful daily interactions, or zero unapproved consequential actions.

   Answer: Pending. Help me define measurable targets after the current Agent OS baseline and home-server capacity are inventoried. At minimum, the release must have zero unapproved consequential actions, no loss of acknowledged data after restart, no duplicate proactive notifications, and successful completion of the approved daily workflows.

## A2. Deployment and ownership

7. **[BLOCKER] What server/hypervisor and target VM will run the system?** Include Linux distribution/version, CPU, RAM, storage, GPU availability, and whether nested containers are allowed.

   Answer: Deferred until the merged assistant works locally. The eventual target remains a dedicated Proxmox VM named `jarvis-vm` on host `shadow`, but do not create or size it during the local-development stage. The following values are provisional future recommendations only: Debian 13 stable (`trixie`) minimal server; 4 vCPU; 12 GB RAM when host capacity permits, otherwise 8 GB minimum; and a 120 GB thin-provisioned NVMe-backed disk. Inspect the live Proxmox host and measure the local application before finalizing any allocation. No initial GPU passthrough is planned.

   For networking, provisionally use `192.168.1.136` only after verifying it is unused. Prefer a router DHCP reservation bound to `jarvis-vm`'s virtual NIC MAC address; alternatively configure a guest static address outside the DHCP pool. Proxmox can provide the stable virtual MAC, but ordinary Proxmox VM settings do not by themselves reserve a guest LAN address unless cloud-init/network configuration is used. Docker Compose static addresses apply only inside Docker networks and do not solve VM LAN addressing. The ISP's changing public IP is a separate issue handled by the outbound Cloudflare Tunnel, so public DNS does not need to track the ISP address.
8. **[BLOCKER] Will Agent OS Dashboard, Hermes, FastAPI, and supporting databases run on one VM or separate hosts/containers?**

   Answer: Agent OS Dashboard, Hermes, FastAPI, and the supporting databases should initially run together in one dedicated Proxmox VM provisionally named `jarvis-vm`. Do not place the assistant stack on the Media VM. Separate the components as private services/containers inside `jarvis-vm`. Re-evaluate a separate database VM only if measured resource use, security isolation, availability, or multiple-writer requirements justify it. Inspect available Proxmox host resources before creating and sizing `jarvis-vm`.
9. **[BLOCKER] What is the private access method?** Examples: Tailscale only, reverse proxy behind your WAF, VPN/LAN only, or a combination.

   Answer: I want to access the assistant from any authorized device, including away from home, but it must not be openly accessible to arbitrary internet users. Use the existing Cloudflare Zero Trust setup: publish only the Agent OS application entry point through Cloudflare Tunnel and protect it with Cloudflare Access plus the application's own multi-user login. Administrative access to Proxmox, SSH, and private LAN services uses enrolled Cloudflare WARP devices and the private `192.168.1.0/24` route. Do not add router port forwarding. Hermes internals, FastAPI, databases, Redis, and MCP endpoints must remain on loopback or a private VM/container network.
10. **[BLOCKER] What hostname/domain and TLS termination point will be used, if any?**

    Answer: I own `shadowcoder.org` and prefer `jarvis.shadowcoder.org` for the assistant. The existing home-server documentation uses `vaultnode.online` for other services, but that does not determine the assistant hostname. Configure `shadowcoder.org` in Cloudflare if it is not already managed there, terminate public TLS at the Cloudflare edge, and route only `jarvis.shadowcoder.org` through Cloudflare Tunnel to the Agent OS application entry point. Internal service-to-service traffic must remain private and must not be published as additional Cloudflare routes. Verify domain ownership, Cloudflare zone status, DNS, and tunnel routing before deployment.
11. **[IMPORTANT] Do you prefer systemd services, Docker Compose, another container orchestrator, or native processes?**

    Answer: Use a hybrid deployment. Run Agent OS, FastAPI, databases, and ordinary supporting services with Docker Compose because that is the established and preferred application pattern. Run Hermes natively under systemd as a dedicated unprivileged Linux user named `hermes`. Hermes officially provides `hermes gateway install --system --run-as-user hermes --start-now`, which gives boot startup and service supervision without running Hermes as root. Native systemd operation avoids complicated container bind mounts for OAuth state, skills, sessions, MCP subprocesses, CLI tools, and approved filesystem access. Docker isolation would be useful for a stateless service, but Hermes is a stateful host-integrated agent and would otherwise require broad mounts or Docker access that weaken the apparent isolation. Document normal administration through `hermes gateway status|restart|stop` and include the systemd unit in backup/recovery documentation.

    Create `hermes` as a dedicated non-root service account with its own home directory and no password-based remote login. Administrators use their normal account and `sudo -iu hermes` when interactive Hermes setup or OAuth is required. Set `HERMES_HOME=/home/hermes/.hermes`; this keeps configuration, `.env` secrets, OAuth state, sessions, skills, memory, cron definitions, MCP registrations, and logs under one service-owned, backupable path. Directory ownership should be `hermes:hermes`, the directory should not be readable by other ordinary users, and secrets must remain in `/home/hermes/.hermes/.env` rather than `config.yaml`.
12. **[IMPORTANT] Are separate development, staging, and production environments required, or is one production VM plus local development sufficient?**

    Answer: Focus only on local development on my Mac for now. Do not create the Proxmox production VM or a permanent staging environment until the assistant works the way I want locally. When local behavior is ready, use a disposable sandbox for deployment and migration testing, then create the production `jarvis-vm` on Proxmox.
13. **[IMPORTANT] Should the projects remain separate repositories, become a monorepo, or remain separate with one deployment repository?**

    Answer: Keep the existing Agent OS Dashboard, Hermes installation/profile, and legacy Personal Assistant repositories separate. Do not copy Hermes or the legacy repositories into Agent OS. Keep deployment definitions and operational documentation with Agent OS initially, or create a small dedicated private deployment repository if Compose/systemd configuration grows beyond the application boundary. Preserve clear ownership rather than forcing a monorepo.
14. **[IMPORTANT] Who is responsible for OS patches, Hermes upgrades, dependency updates, certificate renewal, backups, and outage response?**

    Answer: The home-server owner is the final operator and approval authority. Automate update availability, certificate/tunnel health, backups, and outage alerts through existing Cloudflare/Uptime Kuma/Discord mechanisms, but do not perform unattended major Hermes, database, Proxmox, or application upgrades. Document a repeatable patch, backup, test, rollback, and sign-off procedure before enabling automatic maintenance.

## A3. Security, privacy, and data policy

15. **[BLOCKER] What data is forbidden from leaving your network?** Consider raw audio, precise location, health/workout notes, vault content, camera data, messages, contacts, and Home Assistant state.

    Answer:
16. **[BLOCKER] Which data may be sent to OpenAI and OpenRouter?** Are their permissions identical, or should OpenRouter receive a reduced context?

    Answer:
17. **[BLOCKER] Which actions must always require approval, regardless of prior approval or learned preference?**

    Answer:
18. **[BLOCKER] Which actions are permanently forbidden?** Confirm whether locks, garage doors, alarms, cameras, ovens, purchases, deletion, and public posting remain denied.

    Answer:
19. **[IMPORTANT] How long should conversations, raw tool results, audit receipts, location history, generated media, logs, and raw audio be retained?**

    Answer:
20. **[IMPORTANT] Do you require a global “privacy mode” or “local-only mode” that prevents cloud-provider calls for selected sessions?**

    Answer:
21. **[IMPORTANT] What secret-management approach should production use?** Examples: Hermes secret store, root-owned environment files, 1Password/Bitwarden integration, Docker secrets, or another manager.

    Answer: Bitwarden is the human-managed recovery source of truth. Runtime secrets should use the service's supported secret store, root-owned environment files with restrictive permissions, or Docker secrets where appropriate. Hermes provider credentials must remain in the Hermes production profile/secret environment. Secrets must never be committed to Git, embedded in Compose files, copied into browser bundles, or exposed through Agent OS status APIs. The Restic recovery password must also remain in Bitwarden and a second independent offline location.
22. **[IMPORTANT] What should happen if the approval UI is unavailable?** Recommended default: fail closed and do not execute.

    Answer:
23. **[IMPORTANT] Should sensitive values in audit records be encrypted field-by-field, or is encrypted full-volume storage plus strict access control sufficient?**

    Answer:
24. **[IMPORTANT] Are there legal, employment, household-consent, or regional privacy constraints that affect message storage, voice recording, location, or smart-device data?**

    Answer:

## A4. Reliability, cost, and operations

25. **[BLOCKER] What data-loss tolerance is acceptable?** State target RPO, for example: no acknowledged conversations lost, or at most 15 minutes.

    Answer:
26. **[BLOCKER] What recovery-time target is acceptable after a VM or disk failure?** State target RTO.

    Answer:
27. **[IMPORTANT] Where will encrypted backups be stored, and how often should restore drills run?**

    Answer: No dedicated Restic/B2 backup is required while the assistant is being developed locally with disposable test data. Keep source code in Git and do not place irreplaceable personal data exclusively in the development instance. Revisit production backups only before `jarvis-vm` becomes authoritative for real conversations, memory, tasks, vault data, or user accounts. At that future point, back up only irreplaceable state rather than the entire VM.
28. **[IMPORTANT] What monthly spend limits should apply to OpenRouter, Google Maps, storage, speech services, and other APIs?**

    Answer:
29. **[IMPORTANT] Should Hermes stop, degrade, or ask permission when a provider budget threshold is reached?**

    Answer:
30. **[IMPORTANT] What observability do you want?** Examples: dashboard health only, structured logs, metrics, traces, error alerts, cost alerts, and mobile notifications.

    Answer: Reuse the existing Uptime Kuma monitoring foundation and add Agent OS/Hermes capability health in the dashboard. Require structured redacted logs, service liveness and readiness checks, backup monitoring, provider/integration status, error alerts, and spend alerts. Add metrics or traces only where they materially improve diagnosis. Monitoring must distinguish Agent OS, Hermes, FastAPI, database, Cloudflare Tunnel, provider, and integration failures so one degraded component does not make the entire system appear down.
31. **[IMPORTANT] Where should operational alerts be delivered?**

    Answer: Deliver infrastructure and backup alerts to the existing Shadow Zone Discord notification setup, using dedicated channels by concern where practical. Consequential assistant communications must still follow the approval policy; system health and backup-failure alerts may be sent automatically. A second non-Discord path should be considered later for failures that also affect Discord or the tunnel.
32. **[IMPORTANT] What uptime is expected, and may the service perform scheduled maintenance automatically?**

    Answer:
33. **[IMPORTANT] What are acceptable end-to-end latency targets for text, first streamed token, push-to-talk transcription, and spoken response?**

    Answer:
34. **[IMPORTANT] How many concurrent conversations, tool runs, scheduled jobs, and connected clients should the first deployment support?**

    Answer:

## A5. Source and licensing

35. **[BLOCKER] Have all still-valid credentials found in Personal Assistant V1 been rotated or revoked, not only the V2 Google Maps key?**

    Answer:
36. **[IMPORTANT] Should V1 and V2 remain private historical archives, be sanitized and preserved, or eventually be deleted?**

    Answer:
37. **[IMPORTANT] Must all copied/ported code retain original commit history or attribution, and have third-party licenses been reviewed for redistribution?**

    Answer:

---

# B. Phase 0 - Security cleanup and baseline checkpoint

Answer before Phase 0 begins.

1. **[BLOCKER] Which uncommitted Agent OS changes are intentional, who owns them, and may they be checkpointed in their current state?**

   Answer:
2. **[BLOCKER] Which branch/commit is the authoritative Agent OS baseline?**

   Answer:
3. **[BLOCKER] Where is the live Agent OS database, vault, media directory, configuration, and secret environment currently stored?**

   Answer:
4. **[BLOCKER] Is Agent OS currently serving real users/data, and what maintenance window is available for backup and restore testing?**

   Answer:
5. **[BLOCKER] Which V1 credentials remain potentially valid and need revocation verification?**

   Answer:
6. **[IMPORTANT] Should secret-bearing Git history be rewritten, or will the legacy repositories be made private and archived after rotation?**

   Answer:
7. **[IMPORTANT] What backup destination and encryption key will be used for the baseline snapshot?**

   Answer: Use the existing encrypted Restic-to-Backblaze-B2 design, with a dedicated repository path for `jarvis-vm` rather than mixing it with Media VM or Uptime Kuma snapshots. The Restic encryption passphrase is managed through Bitwarden and must also have an independent offline recovery copy. Add the planned 500 GB local backup target later where capacity permits. Do not write credential values into this questionnaire.
8. **[IMPORTANT] What exact restore test proves the checkpoint is usable?** Include conversations, vault, media references, settings, and authentication.

   Answer: Restore the baseline into an isolated scratch directory or disposable VM, verify file counts/checksums where appropriate, open the restored Agent OS database, read representative conversations and vault records, resolve representative media references, restore settings with secrets supplied separately, start the application, authenticate, and complete a read-only test conversation. For databases, use application-consistent dumps or supported SQLite backup procedures rather than relying on an unsafe live file copy. Record the commands and result, and repeat after the assistant stack is added.
9. **[IMPORTANT] Which known failing tests, warnings, dependency vulnerabilities, or unsupported runtimes are accepted at baseline versus required to be fixed first?**

   Answer:
10. **[IMPORTANT] How long must the pre-merger checkpoint and legacy repositories be retained?**

    Answer:

**Phase 0 entry gate:** authoritative commit identified, secrets handled, real backup produced, restore proven, current failures documented.

---

# C. Phase 1 - ADRs and contract freeze

Answer before Phase 1 begins.

1. **[BLOCKER] Is Hermes definitively the canonical conversation runtime, or is this still contingent on the Phase 2/3 spike?** Recommended wording may be “target authority pending parity gate.”

   Answer:
2. **[BLOCKER] Which API surface should be treated as the candidate strategic interface: Hermes full-agent API/gateway, Hermes proxy, ACP, or a custom adapter?**

   Answer:
3. **[BLOCKER] What is the canonical external identity model?** Define user ID, device ID, channel identity, household member identity, session ID, and provider resume ID.

   Answer:
4. **[BLOCKER] What exact fields bind an approval to an action?** At minimum consider actor, normalized action, parameters, destination, content hash, expiry, idempotency key, and policy version.

   Answer:
5. **[BLOCKER] Can an approval be remembered for a scope/time period, or is every consequential action one-time only?**

   Answer:
6. **[IMPORTANT] What is the contract versioning and deprecation policy between TypeScript, FastAPI, and Hermes tools?**

   Answer:
7. **[IMPORTANT] What delivery guarantees are required for stream events and action receipts?** At-most-once, at-least-once, or effectively-once through idempotency?

   Answer:
8. **[IMPORTANT] How should backpressure, reconnect, stream replay, duplicate events, and out-of-order events be handled?**

   Answer:
9. **[IMPORTANT] What is the canonical error taxonomy?** Separate authentication, authorization, validation, timeout, cancellation, provider exhaustion, policy denial, tool failure, and partial success.

   Answer:
10. **[IMPORTANT] Which fields must be redacted from logs, traces, errors, health responses, and browser-visible activity?**

    Answer:
11. **[IMPORTANT] What observability fields are mandatory on every request?** Suggested: correlation ID, run ID, session ID, actor ID, tool ID, policy version, provider/model, latency, and redacted outcome.

    Answer:
12. **[IMPORTANT] What is the contract for attachments, images, citations, generated media, voice transcripts, and future multimodal input?**

    Answer:
13. **[IMPORTANT] Is Agent OS’s existing SSE event model frozen exactly, or may it be versioned to represent Hermes behavior more honestly?**

    Answer:
14. **[IMPORTANT] Which system owns usage/cost accounting after cutover?**

    Answer:

**Phase 1 entry gate:** identities, authorities, approval binding, versioning, error semantics, event semantics, and observability fields are decided.

---

# D. Phase 2 - Deploy and validate Hermes on the VM

**Deferred until local-development acceptance passes.** Do not answer or execute this phase while the product is still being shaped locally. The values below are retained as future deployment notes, not current work.

1. **[BLOCKER] What is the exact VM address, Linux version, service user, filesystem layout, and `$HERMES_HOME` path?**

   Answer: Planned values are: VM name `jarvis-vm`; provisional LAN address `192.168.1.136` after an availability check and router DHCP reservation; Debian 13 stable (`trixie`) minimal server; 4 vCPU; 12 GB RAM when host capacity permits, otherwise 8 GB minimum; 120 GB thin-provisioned NVMe-backed disk with discard/TRIM; no initial GPU passthrough; dedicated non-root Linux user `hermes`; and `HERMES_HOME=/home/hermes/.hermes`. The Proxmox host is `shadow` at `192.168.1.60`, the Media VM is `192.168.1.135`, and Uptime Kuma is `192.168.1.50`. Before creating the VM, inspect live host CPU, total/free RAM, free NVMe capacity, existing reservations, and integrated graphics. The current SSH key does not authorize access to the Proxmox host, so these values remain provisional until that live inspection is completed.
2. **[BLOCKER] How will the headless VM complete and refresh ChatGPT/Codex OAuth?** Who can access the browser/device authorization flow?

   Answer:
3. **[BLOCKER] Which OpenAI Codex model should be the default, and which OpenRouter model(s) are acceptable fallbacks?**

   Answer:
4. **[BLOCKER] What conditions trigger fallback?** Examples: transport failure, rate limit, provider outage, model unavailable, timeout before output. Confirm that fallback must not occur after tool effects or visible streamed output.

   Answer:
5. **[BLOCKER] What service supervisor and restart policy will run Hermes and its gateway?**

   Answer: Run Hermes natively under systemd as the dedicated `hermes` user, while keeping Agent OS, FastAPI, databases, and ordinary support services in Docker Compose. Install the gateway as a Linux system service using the installed Hermes version's supported command, currently `hermes gateway install --system --run-as-user hermes --start-now`. The unit must start at boot after networking, restart on failure with bounded backoff, use `HERMES_HOME=/home/hermes/.hermes`, preserve state, and pass status, restart, VM reboot, OAuth persistence, session persistence, MCP discovery, and graceful-shutdown tests. Do not run the unit as root and do not run Hermes on the Media VM.
6. **[IMPORTANT] Which Hermes version will be pinned, and what is the update/rollback policy?**

   Answer:
7. **[IMPORTANT] What outbound hosts must the VM reach, and what firewall/DNS restrictions will be applied?**

   Answer: The VM sits on the existing `192.168.1.0/24` LAN behind the router, with no inbound router port forwarding. Allow only the outbound destinations required for Debian updates, Hermes/OpenAI Codex OAuth, OpenRouter, Cloudflare Tunnel, Backblaze B2/Restic, Discord, Spotify, Home Assistant, Google Maps/Open-Meteo, and explicitly approved MCP integrations. Determine exact hostnames from installed-version documentation during deployment, then document and restrict them where practical. Internal services must be reachable only on loopback or the private VM/container network.
8. **[IMPORTANT] Will Hermes telemetry or diagnostics be enabled, and what data may they contain?**

   Answer:
9. **[IMPORTANT] What OpenRouter hard spend limit and provider rate limits should be configured?**

   Answer:
10. **[IMPORTANT] Which Hermes profile, skills, memories, MCP servers, and gateway channels should exist in production initially?** Recommended: minimum required only.

    Answer:
11. **[IMPORTANT] How will Hermes state, auth, skills, configuration, cron jobs, and logs be backed up and restored?**

    Answer: Add the Hermes production profile and required state to the dedicated `jarvis-vm` Restic repository, encrypted to Backblaze B2 and later the local backup disk. Include configuration, skills, memory/session state, cron definitions, MCP registrations, service definitions, and redacted operational logs as appropriate. Keep provider credentials and Restic credentials out of documentation and restore them separately from Bitwarden or the approved secret store. Perform a scratch restore and prove Hermes can start, discover its tools, load an acknowledged session, and run a read-only response after restoration.
12. **[IMPORTANT] What health check determines whether Hermes is ready versus merely alive?**

    Answer: Uptime Kuma should monitor an authenticated or safely redacted private health endpoint. Liveness means the supervised process is running. Readiness means Hermes has loaded its production profile, can access session state, has discovered required tools/MCP servers, and has at least one usable configured provider. Capability status should separately show degraded integrations such as Discord, Spotify, Home Assistant, or OpenRouter rather than marking the entire assistant unavailable. The exact endpoint must be confirmed against the installed Hermes version.
13. **[IMPORTANT] What controlled failure will prove fallback without causing duplicate actions or unexpected spend?**

    Answer:
14. **[IMPORTANT] Will `hermes proxy` exist only during migration, and what date/condition removes it?**

    Answer:

**Phase 2 entry gate:** VM topology, OAuth path, models, budgets, service management, fallback safety, backup, and version pin are decided.

---

# E. Phase 3 - Hermes adapter in Agent OS

Answer before Phase 3 begins.

1. **[BLOCKER] Which tested Hermes endpoint and protocol will the adapter use?** Include URL, transport, streaming format, and supported cancellation mechanism.

   Answer:
2. **[BLOCKER] How will Agent OS authenticate to Hermes?** Define credential type, storage, rotation, scopes, and failure behavior.

   Answer:
3. **[BLOCKER] Does the Hermes endpoint expose the full agent loop or inference only?** If inference only, which duplicate responsibilities remain temporarily in Agent OS?

   Answer:
4. **[BLOCKER] How is cancellation propagated through Hermes, nested tools, MCP processes, and paid jobs?**

   Answer:
5. **[BLOCKER] What retries are allowed before output, after output, before a tool effect, and after a possible tool effect?**

   Answer:
6. **[IMPORTANT] How should stream reconnection work if the dashboard disconnects temporarily?**

   Answer:
7. **[IMPORTANT] What maximum request size, attachment size, response size, timeout, and concurrent run limits apply?**

   Answer:
8. **[IMPORTANT] How will Agent OS distinguish user cancellation, timeout, provider failure, policy denial, and malformed terminal state?**

   Answer:
9. **[IMPORTANT] Should Agent OS persist the user turn before Hermes preflight/provider execution so every accepted request has a terminal durable outcome?** Recommended: yes.

   Answer:
10. **[IMPORTANT] Is the feature flag global, per user, per session, or per request?**

    Answer:
11. **[IMPORTANT] What parity test set must pass before changing the default from `legacy`?**

    Answer:
12. **[IMPORTANT] How will provider/model attribution and fallback events be represented without exposing credentials?**

    Answer:
13. **[IMPORTANT] How should Hermes downtime affect the dashboard?** Options: read-only history, legacy fallback, queued request, explicit unavailable state.

    Answer:

**Phase 3 entry gate:** endpoint, service auth, cancellation, retries, stream recovery, limits, persistence order, and fallback behavior are fixed.

---

# F. Phase 4 - Provider and session UX

Answer before Phase 4 begins.

1. **[BLOCKER] Should users select a specific provider/model, use automatic routing, or only see a single “best available” option?**

   Answer:
2. **[BLOCKER] Does manual OpenRouter selection bypass OpenAI entirely for that session, or remain a fallback preference?**

   Answer:
3. **[IMPORTANT] Must the user approve fallback when it changes provider privacy terms or expected cost?**

   Answer:
4. **[IMPORTANT] Which provider details should be visible: model, provider, auth type, fallback event, cost estimate, latency, health, and quota state?**

   Answer:
5. **[IMPORTANT] Should provider/model choice persist globally, per workspace, per session, or per message?**

   Answer:
6. **[IMPORTANT] What should “degraded” mean in the UI, and which capabilities remain available in that state?**

   Answer:
7. **[IMPORTANT] What accessible interaction is required when a fallback occurs or approval is requested?** Include keyboard, screen reader, mobile, and non-color indicators.

   Answer:
8. **[IMPORTANT] Should the dashboard expose a local-only mode or disable-cloud toggle?**

   Answer:
9. **[IMPORTANT] How should historical sessions display models/providers that are no longer configured?**

   Answer:

**Phase 4 entry gate:** selection model, persistence scope, fallback consent, status language, and accessibility behavior are defined.

---

# G. Phase 5 - Conversation authority migration

Answer before Phase 5 begins.

1. **[BLOCKER] How many existing sessions/messages/media references must be preserved, and are all of them worth migrating?**

   Answer:
2. **[BLOCKER] Is a read-only archive acceptable if lossless Hermes import is impossible?**

   Answer:
3. **[BLOCKER] What exact cutover date/window and rollback period will be used?**

   Answer:
4. **[BLOCKER] May dashboard, Discord, and voice clients share one session automatically, or must cross-channel continuation require explicit linking?**

   Answer:
5. **[BLOCKER] How are channel identities mapped to the authorized owner without allowing another Discord user or device to inherit private context?**

   Answer:
6. **[IMPORTANT] Must message edits, retries, branches, deleted messages, compactions, usage records, citations, and attachments be migrated?**

   Answer:
7. **[IMPORTANT] What is the stable ID mapping strategy if Hermes and Agent OS use different ID formats?**

   Answer:
8. **[IMPORTANT] What readback verification proves an import is complete before the old source is retired?**

   Answer:
9. **[IMPORTANT] How are active/in-flight conversations handled during cutover?**

   Answer:
10. **[IMPORTANT] Which search/export features must work against the archive and new sessions?**

    Answer:
11. **[IMPORTANT] How long is the old SQLite database retained, and who may access it?**

    Answer:
12. **[IMPORTANT] What happens if Hermes state schema changes during the migration project?**

    Answer:
13. **[IMPORTANT] Should conversation deletion propagate to backups/archives, and how will deletion requests be audited?**

    Answer:

**Phase 5 entry gate:** migration scope, identity mapping, cutover, archive behavior, verification, deletion, and rollback period are approved.

---

# H. Phase 6 - Deterministic FastAPI service

Answer before Phase 6 begins.

1. **[BLOCKER] Which domains belong in FastAPI in the first release?** Choose from approvals, tasks, goals, workouts, saved places, maps, weather, voice, media metadata, or others.

   Answer:
2. **[BLOCKER] Which domains remain in Next.js temporarily, and how will duplicate APIs be avoided?**

   Answer:
3. **[BLOCKER] Will FastAPI use the existing SQLite database, a new SQLite database, or PostgreSQL?** Identify the single writer/authority for each table.

   Answer:
4. **[BLOCKER] What service-auth mechanism will Next.js and Hermes use with FastAPI?**

   Answer:
5. **[BLOCKER] How are authorization scopes represented and enforced independently of authentication?**

   Answer:
6. **[IMPORTANT] What database migration framework and rollback policy will be used?**

   Answer:
7. **[IMPORTANT] What background work, if any, belongs in FastAPI rather than Hermes cron/jobs?**

   Answer:
8. **[IMPORTANT] What timezone and locale rules apply to stored timestamps, reminders, routes, and user-visible formatting?**

   Answer:
9. **[IMPORTANT] What structured logging, metrics, traces, audit events, and alerting are required?**

   Answer:
10. **[IMPORTANT] What API versioning, pagination, concurrency-control, and optimistic-locking conventions will be used?**

    Answer:
11. **[IMPORTANT] How are idempotency records retained, expired, and recovered after restart?**

    Answer:
12. **[IMPORTANT] How are partial successes represented when an external action succeeds but receipt persistence fails?**

    Answer:
13. **[IMPORTANT] What OpenAPI surfaces may be visible, and should production docs be disabled or authenticated?**

    Answer:
14. **[IMPORTANT] What is the exact deployment boundary: process, container, port, health endpoints, and startup order?**

    Answer: Deploy FastAPI on the private network inside `jarvis-vm` using the established Docker Compose pattern unless implementation evidence favors systemd. Do not publish its port through Cloudflare Tunnel or bind it to the LAN. Agent OS and Hermes should reach it over a private container/loopback address using scoped service authentication. Start the database and migrations first, then FastAPI readiness, then Agent OS/Hermes consumers. Uptime Kuma should observe a safely redacted private liveness/readiness path. Exact container name, internal port, Compose network, health endpoint, and startup dependencies must be fixed during Phase 6 and recorded in deployment documentation.

**Phase 6 entry gate:** domain scope, data store, writers, service auth/scopes, migrations, idempotency, observability, and deployment are decided.

---

# I. Phase 7 - V2 Maps, Places, weather, and location

Answer before Phase 7 begins.

1. **[BLOCKER] Which exact V2 capabilities are required after comparing them to current Agent OS behavior?**

   Answer:
2. **[BLOCKER] What is the approved source for current location?** Browser geolocation, phone/device integration, saved place, IP approximation, Home Assistant, or manual input?

   Answer:
3. **[BLOCKER] At what precision may location be stored and sent to Google/Open-Meteo/OpenAI/OpenRouter?**

   Answer:
4. **[BLOCKER] Where will the encryption key for precise saved locations live, and how is key rotation/recovery handled?**

   Answer:
5. **[IMPORTANT] Which Google Maps APIs are enabled, with what API restrictions, quotas, and monthly budget alerts?**

   Answer:
6. **[IMPORTANT] Which route modes, units, countries, languages, accessibility needs, and transit preferences are required?**

   Answer:
7. **[IMPORTANT] What cache TTLs are acceptable for weather, places, routes, geocoding, and current location?**

   Answer:
8. **[IMPORTANT] What should work during Google Maps or internet failure?** Examples: cached results, OpenStreetMap fallback, manual link, or explicit unavailable state.

   Answer:
9. **[IMPORTANT] Must route/place results include provider attribution or comply with display/storage restrictions?**

   Answer:
10. **[IMPORTANT] How long may precise location requests and route history remain in logs, audit records, and conversations?**

    Answer:
11. **[IMPORTANT] May location be injected automatically into every request, or only when a tool explicitly needs it?** Recommended: explicit need and minimum precision.

    Answer:
12. **[IMPORTANT] Is Redis justified by measured load, or should the first version use process/SQLite caching?**

    Answer:
13. **[IMPORTANT] Which real test locations and routes may be used without exposing home/work addresses in fixtures or logs?**

    Answer:

**Phase 7 entry gate:** feature scope, location source/precision, encryption, provider restrictions, cost, cache, outage behavior, and retention are fixed.

---

# J. Phase 8 - Expose Agent OS capabilities to Hermes

Answer before Phase 8 begins.

1. **[BLOCKER] Will the bridge be remote private MCP or a Hermes plugin calling authenticated HTTP?** If undecided, define a time-boxed spike and selection criteria.

   Answer:
2. **[BLOCKER] Which read-only tools are included in the first tool catalog?**

   Answer:
3. **[BLOCKER] Which write tools are explicitly excluded until later?**

   Answer:
4. **[BLOCKER] What scopes does the Hermes service identity receive, and which endpoint enforces them?**

   Answer:
5. **[BLOCKER] How does a tool request an Agent OS approval and later resume the exact suspended action without parameter substitution?**

   Answer:
6. **[IMPORTANT] How are tool names, schemas, and versions kept stable across Hermes and FastAPI upgrades?**

   Answer:
7. **[IMPORTANT] What maximum tool-result size, pagination, timeout, and concurrency limits apply?**

   Answer:
8. **[IMPORTANT] What circuit-breaker behavior prevents a failing backend from causing repeated tool calls or retry storms?**

   Answer:
9. **[IMPORTANT] How are service credentials rotated without interrupting in-flight operations?**

   Answer:
10. **[IMPORTANT] Which tool outputs require redaction before they enter model context or audit logs?**

    Answer:
11. **[IMPORTANT] Can Hermes memory store any returned life data, or must certain tool outputs be marked non-memorable?**

    Answer:
12. **[IMPORTANT] What proof is required before removing Agent OS's duplicate MCP client/tool implementation?**

    Answer:
13. **[IMPORTANT] How will tool discovery failure or partial capability loss appear in Agent OS and Hermes?**

    Answer:

**Phase 8 entry gate:** transport, catalog, scopes, approval resume, schema versioning, limits, redaction, memory policy, and outage handling are decided.

---

# K. Phase 9 - Voice experience

Answer before Phase 9 begins.

1. **[BLOCKER] Which devices and operating systems must support voice first?** Browser on macOS, iPhone/iPad PWA, Raspberry Pi, dedicated microphone, or another device?

   Answer:
2. **[BLOCKER] Is cloud transcription/speech allowed, and if so, which providers may receive audio or transcripts?**

   Answer:
3. **[BLOCKER] What languages, accents, voices, and pronunciation requirements are needed?**

   Answer:
4. **[BLOCKER] What raw-audio and transcript retention policy applies to success, failure, debugging, and user opt-in diagnostics?**

   Answer:
5. **[IMPORTANT] What target latency is acceptable from button press to transcript and from final text to first spoken audio?**

   Answer:
6. **[IMPORTANT] Should TTS stream while the answer is generated, or begin only after the final answer is complete?**

   Answer:
7. **[IMPORTANT] How should barge-in stop TTS, cancel the model run, and cancel any active tools?**

   Answer:
8. **[IMPORTANT] What visual, audible, and hardware indicators prove when the microphone is listening or recording?**

   Answer:
9. **[IMPORTANT] Is wake-word support required for the first voice release, and on which trusted dedicated device?**

   Answer:
10. **[IMPORTANT] Must voice continue locally during internet/provider outages?**

    Answer:
11. **[IMPORTANT] What acoustic conditions must be tested?** Consider background noise, echo, multiple speakers, distance, Bluetooth devices, and speaker feedback.

    Answer:
12. **[IMPORTANT] What accessible non-voice fallback is required for every voice action and approval?**

    Answer:
13. **[IMPORTANT] May spoken responses reveal sensitive information when other people are nearby, or is a private-output mode needed?**

    Answer:

**Phase 9 entry gate:** devices, providers/privacy, languages/voice, retention, latency, interruption semantics, listening indicators, and private output are defined.

---

# L. Phase 10 - Discord, Spotify, and Home Assistant

Answer before Phase 10 begins.

## Discord

1. **[BLOCKER] Which Discord guild, channel(s), thread behavior, and user IDs are authorized?**

   Answer:
2. **[BLOCKER] Should Discord DMs be supported, and how will the bot verify the authorized user?**

   Answer:
3. **[BLOCKER] Which outbound Discord actions require exact final-content approval?**

   Answer:
4. **[IMPORTANT] What bot permissions/intents are necessary, and which should be explicitly denied?**

   Answer:
5. **[IMPORTANT] How long should Discord content and delivery receipts be retained?**

   Answer:
6. **[IMPORTANT] How should edits, deletions, threads, attachments, mentions, and rate limits be handled?**

   Answer:

## Spotify

7. **[BLOCKER] Which Spotify account and playback devices may Hermes control?**

   Answer:
8. **[BLOCKER] Which operations are allowed without confirmation?** Suggested starting scope: search, state, list devices, play/pause/skip on selected devices.

   Answer:
9. **[IMPORTANT] Are queue changes, playlist creation/editing, saved-library changes, and device transfer allowed?** State confirmation requirements.

   Answer:
10. **[IMPORTANT] What should happen when multiple devices are active or the requested device is unavailable?**

    Answer:
11. **[IMPORTANT] Confirm the one-playback-changing-command-per-user-request rule and whether any exception is allowed.**

    Answer:

## Home Assistant

12. **[BLOCKER] What is the Home Assistant URL, version, network path, and dedicated service account strategy?** Do not place the token in this questionnaire.

    Answer:
13. **[BLOCKER] Provide the initial entity/service allowlist and the permanent denylist.**

    Answer:
14. **[BLOCKER] Which single safe scene will be used for the first end-to-end mutation test, and how is it rolled back?**

    Answer:
15. **[BLOCKER] Does any other household member need to consent to or be protected from device control and assistant notifications?**

    Answer:
16. **[IMPORTANT] What climate temperature bounds, light limits, time restrictions, and device-specific safety constraints apply?**

    Answer:
17. **[IMPORTANT] Should state reads include presence, occupancy, energy, cameras, or location? Identify sensitive entities that must never enter model context.**

    Answer:
18. **[IMPORTANT] What should happen if command execution succeeds but confirmation/state readback fails?**

    Answer:
19. **[IMPORTANT] How are Home Assistant token rotation, audit logs, and unavailable entities handled?**

    Answer:

**Phase 10 entry gate:** channel/account identities, permissions, allowlists, confirmations, device constraints, retention, and safe rollback are approved.

---

# M. Phase 11 - Proactive workflows, cron, and webhooks

Answer before Phase 11 begins.

1. **[BLOCKER] What is the user's canonical timezone, and how should daylight-saving changes and travel be handled?**

   Answer: The home-server documentation currently uses `America/Chicago`. Confirm this is still the canonical timezone before enabling schedules. Store timestamps in UTC and evaluate schedules in each user's configured IANA timezone so daylight-saving transitions are handled by the timezone database. Because the assistant will support multiple users, timezone must be a per-user setting; define whether travel changes it automatically, asks for confirmation, or remains fixed.
2. **[BLOCKER] Define quiet hours, permitted delivery channels, and emergency/severe-weather exceptions.**

   Answer:
3. **[BLOCKER] Which initial workflow should be implemented first, with exact trigger, inputs, content, delivery channel, and success condition?**

   Answer:
4. **[BLOCKER] Which proactive workflows may execute tools, communicate externally, or mutate data without a live user present?** Recommended default: read/summarize only unless pre-approved narrowly.

   Answer:
5. **[IMPORTANT] What retry window, maximum attempts, and backoff apply to each workflow?**

   Answer:
6. **[IMPORTANT] How is one logical occurrence identified so restarts/retries cannot deliver duplicates?**

   Answer:
7. **[IMPORTANT] Should missed jobs run after downtime, be skipped, or require review?**

   Answer:
8. **[IMPORTANT] What source freshness is required for weather, calendar, tasks, routes, and briefings?**

   Answer:
9. **[IMPORTANT] How will webhook senders authenticate, rotate credentials, prevent replay, and limit payload size?**

   Answer:
10. **[IMPORTANT] What controls are required in the dashboard: pause, resume, snooze, run now, edit, delete, history, and retry?**

    Answer:
11. **[IMPORTANT] What daily/monthly model and integration budget applies to background work?**

    Answer:
12. **[IMPORTANT] What content should never appear in lock-screen/mobile notifications?**

    Answer:
13. **[IMPORTANT] How long should job inputs, outputs, failures, and delivery receipts be retained?**

    Answer:

**Phase 11 entry gate:** timezone, quiet hours, first workflow, unattended permissions, retries, deduplication, catch-up, webhook security, privacy, and budgets are defined.

---

# N. Phase 12 - Retire duplicate runtimes

Answer before Phase 12 begins.

1. **[BLOCKER] What measured parity criteria must each replacement meet before the corresponding legacy subsystem is removed?**

   Answer:
2. **[BLOCKER] What rollback window is required after Hermes becomes the default?**

   Answer:
3. **[BLOCKER] Which legacy data, migration scripts, provider adapters, and repositories must remain available for recovery or audit?**

   Answer:
4. **[IMPORTANT] Should retired code be deleted, archived in a tag/branch, or moved to a historical directory?**

   Answer:
5. **[IMPORTANT] What usage telemetry proves a subsystem is no longer used?**

   Answer:
6. **[IMPORTANT] What final backup and full bare-metal/empty-VM restore test is required before deletion?**

   Answer: Extend the existing Restic/B2 restore discipline by rebuilding a disposable empty replacement for `jarvis-vm`. Restore Agent OS data and vault, Hermes state/profile/skills/memory/cron/MCP registrations, FastAPI data and database dumps, configuration, service definitions, and required media references; inject secrets separately from Bitwarden; start the stack in documented order; authenticate both users; continue a representative conversation; run a read-only tool; verify one approved safe action in a non-production target; and confirm Uptime Kuma health. The test must succeed before deleting any rollback runtime or archive. Repeat against the future local Restic target when it is added.
7. **[IMPORTANT] How will configuration, secrets, service definitions, databases, vault, media, Hermes state, cron, and MCP registrations be recreated from documentation?**

   Answer:
8. **[IMPORTANT] Which compatibility shims have a mandatory removal date to prevent permanent dual-runtime complexity?**

   Answer:
9. **[IMPORTANT] Who signs off on security, data integrity, accessibility, browser QA, and operational readiness?**

   Answer:
10. **[IMPORTANT] What final incident-response steps exist for provider compromise, leaked token, bad automation, corrupted database, or runaway spend?**

    Answer:

**Phase 12 entry gate:** parity evidence, rollback period, archival policy, restore proof, reproducibility, shim-removal dates, and final sign-off are complete.

---

# O. Cross-phase decisions that should be added to the merger plan after answers

The current merger plan is strong on component responsibilities, phased migration, approvals, and high-level acceptance gates. The answers above will determine whether the following missing or under-specified sections should be added to it:

1. **Named MVP workflows and measurable product-success criteria.**
2. **Exact VM/container/network topology and environment promotion strategy.**
3. **Single-user versus multi-user/household identity and cross-channel account linking.**
4. **Data classification, cloud-disclosure rules, retention, deletion, and non-memorable data policy.**
5. **RPO, RTO, backup locations, key recovery, and full restore-drill cadence.**
6. **Operational ownership, observability, alert delivery, incident response, and upgrade/rollback policy.**
7. **Provider/model choices, fallback triggers, privacy differences, rate limits, and spend ceilings.**
8. **Hermes service API selection and authentication, rather than leaving the permanent integration surface undecided.**
9. **Stream reconnect/backpressure/replay semantics and durable persistence ordering.**
10. **Exact approval binding, expiry, resumption, idempotency, and partial-success semantics.**
11. **Contract versioning and deprecation policy across Next.js, FastAPI, Hermes, and MCP.**
12. **Conversation/channel identity isolation and deletion behavior across archives/backups.**
13. **Database migration strategy and the concrete threshold for SQLite-to-PostgreSQL migration.**
14. **Location encryption-key management, provider restrictions, cache policy, and data licensing/attribution.**
15. **Voice privacy, supported devices/languages, latency targets, and private-output behavior.**
16. **Specific Discord/Spotify/Home Assistant accounts, permissions, allowlists, and rollback actions.**
17. **Cron/webhook replay protection, catch-up policy, notification privacy, and background budgets.**
18. **Legacy-code licensing/provenance, archival policy, parity evidence, and shim-removal deadlines.**

Once this questionnaire is answered, the merger plan should be updated phase-by-phase so each phase has:

- explicit entry assumptions;
- decided defaults;
- a short list of approved deferred spikes;
- exact acceptance metrics;
- rollback criteria;
- and no unresolved blocker that the implementer must guess.
