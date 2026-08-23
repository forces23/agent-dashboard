import { NextRequest, NextResponse } from "next/server";
import { spawn, type ChildProcess } from "child_process";
import { existsSync } from "fs";
import { homedir } from "os";
import { claudeEnv } from "@/lib/claude-env";
import { resolveAllowedPath } from "@/lib/filesystem-security";
import { buildClaudeArgs } from "@/lib/claude-args";
import { claudeRequestSchema, readValidatedJson } from "@/lib/api-contracts";
import { claudeExitReason, encodeSse, normalizeClaudeEvent, type AgentEvent } from "@/lib/agent-events";
import { conversations } from "@/lib/conversations";
import { errorCode, errorMessage } from "@/lib/runtime-control";

// Must run on the Node runtime (spawns a child process), and only works where
// the `claude` CLI is installed + logged in — i.e. your local machine.
export const runtime = "nodejs";

const BIN = () => process.env.CLAUDE_BIN || "claude";

type ManagedChild = Pick<ChildProcess, "kill" | "exitCode" | "signalCode" | "pid">;

function signalTree(child: ManagedChild, signal: NodeJS.Signals) {
  if (process.platform !== "win32" && child.pid) {
    try { process.kill(-child.pid, signal); return; } catch { /* fall back to direct child */ }
  }
  child.kill(signal);
}

function terminate(child: ManagedChild) {
  signalTree(child, "SIGTERM");
  const force = setTimeout(() => {
    // Always target the process group: the CLI may have exited while an MCP descendant ignored SIGTERM.
    signalTree(child, "SIGKILL");
  }, 1_000);
  force.unref();
}

// POST /api/claude  { prompt, sessionId?, cwd?, permissionMode?, stream? }
// Drives the local `claude` CLI on your Claude subscription. `stream: true` returns
// an SSE stream of the raw claude events (system/assistant/tool_use/result +
// partial text chunks) so the UI can show live progress — the terminal's loading
// detail, in the chat. Off the spend meter (subscription).
export async function POST(req: NextRequest) {
  const parsed = await readValidatedJson(req, claudeRequestSchema);
  if (!parsed.ok) return parsed.response;
  const { prompt, sessionId, cwd, permissionMode, appendSystem, stream, conversationId, userMessageId, assistantMessageId } = parsed.data;
  const repo = conversationId ? conversations() : null;
  if (conversationId && userMessageId && assistantMessageId) {
    const conversation = repo!.getSession(conversationId);
    if (!conversation) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
    if (!conversation.messages.some((message) => message.id === userMessageId)) repo!.addMessage({ id: userMessageId, sessionId: conversationId, role: "user", content: prompt });
  }
  const persistence = conversationId && assistantMessageId ? { conversationId, assistantMessageId } : undefined;
  const persistFailure = (content: string, status: "error" | "aborted" | "timeout" = "error") => {
    if (persistence) repo!.addMessage({ id: persistence.assistantMessageId, sessionId: persistence.conversationId, role: "assistant", content, status });
  };
  if (cwd && !existsSync(cwd)) {
    persistFailure("[Run failed: workspace folder was not found.]");
    return NextResponse.json({ error: `Folder not found: ${cwd}` }, { status: 400 });
  }
  const safeCwd = resolveAllowedPath(cwd || homedir());
  if (!safeCwd) {
    persistFailure("[Run failed: workspace folder is outside AGENT_OS_ALLOWED_ROOTS.]");
    return NextResponse.json({ error: "cwd is outside AGENT_OS_ALLOWED_ROOTS" }, { status: 403 });
  }
  if (permissionMode === "bypassPermissions") {
    persistFailure("[Run failed: bypassPermissions is not available through the web application.]");
    return NextResponse.json({ error: "bypassPermissions is not available through the web application" }, { status: 403 });
  }

  let args: string[];
  try {
    args = buildClaudeArgs({ prompt, sessionId, permissionMode, appendSystem, stream: !!stream });
  } catch (error) {
    persistFailure(`[Run failed: ${error instanceof Error ? error.message : "invalid Claude arguments"}]`);
    return NextResponse.json({ error: error instanceof Error ? error.message : "invalid Claude arguments" }, { status: 400 });
  }
  if (stream) return streamResponse(args, safeCwd, req.signal, persistence);

  try {
    const raw = await runClaude(args, safeCwd, req.signal);
    const data = JSON.parse(raw);
    if (data.is_error) {
      persistFailure(`[Run failed: ${data.result ?? "Claude reported an error."}]`);
      return NextResponse.json({ error: data.result ?? "claude reported an error", sessionId: data.session_id }, { status: 502 });
    }
    if (persistence) {
      repo!.addMessage({ id: persistence.assistantMessageId, sessionId: persistence.conversationId, role: "assistant", content: data.result ?? "", model: data.model ?? "claude" });
      if (data.session_id) repo!.updateSession(persistence.conversationId, { claudeSessionId: data.session_id });
    }
    return NextResponse.json({ result: data.result, sessionId: data.session_id, permissionDenials: data.permission_denials ?? [] });
  } catch (e) {
    const code = errorCode(e);
    persistFailure(`[Run ${code === "timeout" ? "timed out" : code === "aborted" ? "stopped" : "failed"}: ${errorMessage(e)}]`, code === "timeout" ? "timeout" : code === "aborted" ? "aborted" : "error");
    return NextResponse.json({ error: errorMessage(e), code }, { status: code === "timeout" ? 504 : code === "aborted" ? 499 : 500 });
  }
}

// SSE stream of newline-delimited claude events.
function streamResponse(args: string[], cwd: string | undefined, signal: AbortSignal, persistence?: { conversationId: string; assistantMessageId: string }) {
  const encoder = new TextEncoder();
  let cancelProcess: (() => void) | undefined;
  const body = new ReadableStream({
    start(controller) {
      const child = spawn(/* turbopackIgnore: true */ BIN(), args, { cwd: cwd || homedir(), env: claudeEnv(), detached: process.platform !== "win32" });
      let buf = "";
      let finished = false;
      let failed = false;
      let sawResult = false;
      let accumulatedText = "";
      let resultText = "";
      let terminalError = "";
      let timedOut = false;
      let usedModel = "claude";
      let timer: ReturnType<typeof setTimeout>;
      const send = (event: AgentEvent) => { try { controller.enqueue(encoder.encode(encodeSse(event))); } catch { /* closed */ } };
      const sendRaw = (raw: unknown) => {
        for (const event of normalizeClaudeEvent(raw)) {
          if (event.type === "fatal") { failed = true; terminalError = event.error; }
          if (event.type === "text") accumulatedText += event.text;
          if (event.type === "capabilities") usedModel = event.model;
          if (event.type === "result") {
            sawResult = true; resultText = event.text ?? resultText;
            if (persistence && event.sessionId) conversations().updateSession(persistence.conversationId, { claudeSessionId: event.sessionId });
          }
          send(event);
        }
      };
      const finish = (reason: "complete" | "aborted" | "error") => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        signal.removeEventListener("abort", onAbort);
        if (persistence) {
          const base = resultText || accumulatedText;
          const status = reason === "complete" ? undefined : reason === "aborted" ? "aborted" : timedOut ? "timeout" : "error";
          const content = status === "error" || status === "timeout" ? `${base}${base ? "\n\n" : ""}[Run ${status === "timeout" ? "timed out" : "failed"}: ${terminalError || "Claude runtime failed."}]` : status === "aborted" ? `${base}${base ? "\n\n" : ""}[Stopped by user.]` : base;
          try { conversations().addMessage({ id: persistence.assistantMessageId, sessionId: persistence.conversationId, role: "assistant", content, status, model: usedModel }); }
          catch (error) { send({ type: "fatal", error: `Conversation persistence failed: ${String(error)}`, code: "internal" }); reason = "error"; }
        }
        send({ type: "done", reason });
        try { controller.close(); } catch { /* response stream was cancelled */ }
      };
      const onAbort = () => {
        terminate(child);
        terminalError = "Request stopped by the user.";
        send({ type: "fatal", error: terminalError, code: "aborted" });
        finish("aborted");
      };
      const onTimeout = () => {
        terminate(child);
        timedOut = true;
        terminalError = "Claude provider timed out after 180 seconds.";
        send({ type: "fatal", error: terminalError, code: "timeout" });
        finish("error");
      };
      timer = setTimeout(onTimeout, 180_000);
      cancelProcess = () => {
        if (finished) return;
        terminate(child);
        terminalError = "Request stopped by the user.";
        finish("aborted");
      };
      if (signal.aborted) onAbort();
      else signal.addEventListener("abort", onAbort, { once: true });

      child.stdout.on("data", (chunk) => {
        buf += chunk.toString();
        let nl;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (line) { try { sendRaw(JSON.parse(line)); } catch { /* partial/non-json */ } }
        }
      });
      child.on("error", (e) => {
        if (finished) return;
        terminalError = e.message.includes("ENOENT")
          ? "claude CLI not found on PATH — run the dev server from a terminal where `claude` works, or set CLAUDE_BIN."
          : e.message;
        send({ type: "fatal", error: terminalError, code: "provider" });
        finish("error");
      });
      child.on("close", (code) => {
        if (finished) return;
        if (buf.trim()) { try { sendRaw(JSON.parse(buf.trim())); } catch { /* ignore */ } }
        if ((code !== 0 || !sawResult) && !failed) {
          failed = true;
          terminalError = code !== 0
            ? `Claude CLI exited with code ${code ?? "unknown"}.`
            : "Claude CLI ended without a valid result event.";
          send({ type: "fatal", code: "provider", error: terminalError });
        }
        finish(claudeExitReason(failed, code, sawResult));
      });
    },
    cancel() { cancelProcess?.(); },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}

function runClaude(args: string[], cwd: string | undefined, signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(/* turbopackIgnore: true */ BIN(), args, { cwd: cwd || homedir(), env: claudeEnv(), detached: process.platform !== "win32" });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const cleanup = () => signal.removeEventListener("abort", onAbort);
    const onAbort = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      terminate(child);
      cleanup();
      reject(new DOMException("user stopped", "AbortError"));
    };
    const timer = setTimeout(() => { if (!settled) { settled = true; signalTree(child, "SIGKILL"); cleanup(); reject(new DOMException("claude timed out after 180s", "TimeoutError")); } }, 180_000);
    if (signal.aborted) onAbort(); else signal.addEventListener("abort", onAbort, { once: true });
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      reject(new Error(err.message.includes("ENOENT")
        ? "claude CLI not found on PATH — run the dev server from a terminal where `claude` works, or set CLAUDE_BIN."
        : err.message));
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      if (code === 0 && stdout.trim()) resolve(stdout);
      else reject(new Error(stderr.trim() || `claude exited with code ${code}`));
    });
  });
}
