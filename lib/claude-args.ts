const PERMISSION_MODES = new Set(["default", "acceptEdits", "plan"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validClaudeSessionId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export function buildClaudeArgs({
  prompt,
  sessionId,
  permissionMode,
  appendSystem,
  stream,
}: {
  prompt: string;
  sessionId?: unknown;
  permissionMode?: unknown;
  appendSystem?: unknown;
  stream: boolean;
}): string[] {
  if (sessionId != null && sessionId !== "" && !validClaudeSessionId(sessionId)) {
    throw new Error("invalid Claude session id");
  }

  const args = ["-p", "--output-format", stream ? "stream-json" : "json"];
  if (stream) args.push("--verbose", "--include-partial-messages", "--forward-subagent-text");
  if (sessionId) args.push("--resume", sessionId);
  if (typeof permissionMode === "string" && PERMISSION_MODES.has(permissionMode)) {
    args.push("--permission-mode", permissionMode);
  }
  if (typeof appendSystem === "string" && appendSystem) {
    args.push(`--append-system-prompt=${appendSystem}`);
  }
  // `-p` accepts the positional prompt. `--` ends option parsing first, so even
  // flag-looking prompt text can never enable another Claude CLI option.
  args.push("--", prompt);
  return args;
}
