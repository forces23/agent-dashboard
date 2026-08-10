import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";
import { existsSync } from "fs";
import { homedir } from "os";
import { claudeEnv } from "@/lib/claude-env";
import { resolveAllowedPath } from "@/lib/filesystem-security";
import { buildClaudeArgs } from "@/lib/claude-args";

// Must run on the Node runtime (spawns a child process), and only works where
// the `claude` CLI is installed + logged in — i.e. your local machine.
export const runtime = "nodejs";

const BIN = () => process.env.CLAUDE_BIN || "claude";

// POST /api/claude  { prompt, sessionId?, cwd?, permissionMode?, stream? }
// Drives the local `claude` CLI on your Claude subscription. `stream: true` returns
// an SSE stream of the raw claude events (system/assistant/tool_use/result +
// partial text chunks) so the UI can show live progress — the terminal's loading
// detail, in the chat. Off the spend meter (subscription).
export async function POST(req: NextRequest) {
  const { prompt, sessionId, cwd, permissionMode, appendSystem, stream } = await req.json();
  if (!prompt || typeof prompt !== "string") {
    return NextResponse.json({ error: "prompt required" }, { status: 400 });
  }
  if (cwd && !existsSync(cwd)) {
    return NextResponse.json({ error: `Folder not found: ${cwd}` }, { status: 400 });
  }
  const safeCwd = resolveAllowedPath(cwd || homedir());
  if (!safeCwd) {
    return NextResponse.json({ error: "cwd is outside AGENT_OS_ALLOWED_ROOTS" }, { status: 403 });
  }
  if (permissionMode === "bypassPermissions") {
    return NextResponse.json({ error: "bypassPermissions is not available through the web application" }, { status: 403 });
  }

  let args: string[];
  try {
    args = buildClaudeArgs({ prompt, sessionId, permissionMode, appendSystem, stream: !!stream });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "invalid Claude arguments" }, { status: 400 });
  }

  if (stream) return streamResponse(args, safeCwd);

  try {
    const raw = await runClaude(args, safeCwd);
    const data = JSON.parse(raw);
    if (data.is_error) {
      return NextResponse.json({ error: data.result ?? "claude reported an error", sessionId: data.session_id }, { status: 502 });
    }
    return NextResponse.json({ result: data.result, sessionId: data.session_id, permissionDenials: data.permission_denials ?? [] });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

// SSE stream of newline-delimited claude events.
function streamResponse(args: string[], cwd?: string) {
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    start(controller) {
      const child = spawn(BIN(), args, { cwd: cwd || homedir(), env: claudeEnv() });
      let buf = "";
      const send = (obj: unknown) => { try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`)); } catch { /* closed */ } };

      child.stdout.on("data", (chunk) => {
        buf += chunk.toString();
        let nl;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (line) { try { send(JSON.parse(line)); } catch { /* partial/non-json */ } }
        }
      });
      child.on("error", (e) => {
        send({ type: "fatal", error: e.message.includes("ENOENT")
          ? "claude CLI not found on PATH — run the dev server from a terminal where `claude` works, or set CLAUDE_BIN."
          : e.message });
        controller.close();
      });
      child.on("close", () => {
        if (buf.trim()) { try { send(JSON.parse(buf.trim())); } catch { /* ignore */ } }
        send({ type: "done" });
        controller.close();
      });
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}

function runClaude(args: string[], cwd?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(BIN(), args, { cwd: cwd || homedir(), env: claudeEnv() });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => { child.kill("SIGKILL"); reject(new Error("claude timed out after 180s")); }, 180_000);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(new Error(err.message.includes("ENOENT")
        ? "claude CLI not found on PATH — run the dev server from a terminal where `claude` works, or set CLAUDE_BIN."
        : err.message));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 && stdout.trim()) resolve(stdout);
      else reject(new Error(stderr.trim() || `claude exited with code ${code}`));
    });
  });
}
