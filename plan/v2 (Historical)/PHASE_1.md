# V2 Phase 1 — Trust boundary

## Goal

Agent OS currently exposes routes that can spend money, read local paths, alter MCP executables, and spawn an authenticated Claude CLI. Phase 1 establishes a small, testable security boundary before more tools are added.

## Security model

### Development

`npm run dev` binds to `127.0.0.1`. Local development does not require a token unless `AGENT_OS_ACCESS_TOKEN` is set.

### Production

`npm start` binds to `127.0.0.1` for use behind a same-host reverse proxy or Cloudflare Tunnel. `AGENT_OS_ACCESS_TOKEN` is mandatory. Without it, protected routes fail closed and the login page explains the missing configuration.

A successful login stores only a deterministic digest in an HttpOnly, SameSite=Strict cookie. The configured token is never sent back to the browser after login and is never stored in client JavaScript.

Intentional API clients may use `Authorization: Bearer <AGENT_OS_ACCESS_TOKEN>`.

### State-changing requests

Cookie-authenticated POST/PATCH/PUT/DELETE API requests must have a same-origin `Origin` header. Bearer clients are exempt because browsers cannot attach that header credential automatically.

### Filesystem scope

`AGENT_OS_ALLOWED_ROOTS` is a comma-separated list of absolute directories. Claude working directories and project-folder discovery must resolve within one of those roots. The default development root is the current user's home directory. Production requires an explicit value.

### Privileged Claude mode

The web application never accepts `bypassPermissions`. Local terminal users can still run the Claude CLI directly when they intentionally need that mode.

## Acceptance criteria

- [x] Production requests without `AGENT_OS_ACCESS_TOKEN` fail closed.
- [x] Invalid login fails without setting a session cookie.
- [x] Valid login sets an HttpOnly, SameSite=Strict session cookie.
- [x] Valid bearer authentication reaches protected API routes.
- [x] Cookie-authenticated cross-origin mutations are rejected.
- [x] MCP registry responses omit `env` and any complete raw config.
- [x] MCP writes reject invalid names, transports, URLs, commands, args, and environment shapes.
- [x] Folder/file/capability routes reject paths outside approved roots.
- [x] `/api/claude` rejects out-of-root working directories.
- [x] `/api/claude` rejects `bypassPermissions`.
- [x] `dev` and `start` bind to loopback by default.
- [x] `.env.example` and README document secure local and tunneled deployment.
- [x] `npm test`, `npx tsc --noEmit`, and `npm run build` pass.

## Out of scope

- Multi-user accounts or roles.
- OAuth/social login.
- Per-tool approval UX; Phase 1 removes the known bypass and establishes authentication. The generalized action policy lands before Hands.
- Moving file-backed state to a database.
- Rewriting the agent runtime.
