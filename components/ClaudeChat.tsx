"use client";
import { useEffect, useRef, useState } from "react";
import Markdown from "./Markdown";
import CapabilitiesPanel, { type Caps } from "./CapabilitiesPanel";
import type { Session, Msg } from "./SessionView";
import { completeStreamedMessage, decodeSse, type AgentEvent } from "@/lib/agent-events";

type Sug = { value: string; hint?: string };
type Cmd = { name: string; description: string; kind?: string };

const PERMISSION_MODES = ["default", "acceptEdits", "plan"];


// Commands with a real headless (claude -p) behaviour. client = handled here;
// builtin = passed through to claude (works on claude >= 2.1.205).
const BUILTIN_COMMANDS: (Cmd & { mode: "client" | "builtin" })[] = [
  { name: "clear", description: "start a fresh conversation", mode: "client" },
  { name: "compact", description: "summarize + free up context", mode: "client" },
  { name: "cost", description: "tokens & cost this session", mode: "client" },
  { name: "help", description: "list commands", mode: "client" },
  { name: "model", description: "switch model, e.g. /model sonnet", mode: "builtin" },
  { name: "effort", description: "effort: low|medium|high|xhigh|max", mode: "builtin" },
  { name: "fast", description: "toggle fast mode", mode: "builtin" },
  { name: "config", description: "set config, e.g. /config thinking=false", mode: "builtin" },
  { name: "mcp", description: "show MCP server status", mode: "builtin" },
];
const CLIENT_CMDS = new Set(BUILTIN_COMMANDS.filter((c) => c.mode === "client").map((c) => c.name));

const COMPACT_PROMPT =
  "Summarize our conversation so far into a compact brief that preserves all decisions, key context, file paths, and open threads, so you can continue seamlessly. Output only the brief.";

const HELP = [
  "**Commands** (type `/` for the menu):",
  "- `/clear` new conversation · `/compact` summarize+free context · `/cost` usage · `/help`",
  "- `/model sonnet`, `/effort high`, `/fast`, `/config key=value`, `/mcp` (status)",
  "- `@path/to/file` to include a file · your **skills** & custom commands run via `/name`",
  "",
  "MCP servers, skills, and subagents all work here — open **TOOLS / SERVERS** to see what's available. Use `acceptEdits` for approved project edits; unrestricted bypass mode is intentionally unavailable in the web app.",
].join("\n");

function stepLabel(name: string, input: Record<string, unknown> = {}): string {
  if (name?.startsWith("mcp__")) { const p = name.split("__"); return `MCP  ${p[1]} / ${p.slice(2).join(".")}`; }
  const f = (input.file_path as string) || (input.path as string) || "";
  if (name === "Read") return `READ ${f}`;
  if (name === "Edit" || name === "Write" || name === "MultiEdit") return `WRITE ${f}`;
  if (name === "Bash") return `EXEC ${String(input.command ?? "").slice(0, 60)}`;
  if (name === "Task") return `AGENT ${(input.subagent_type as string) ?? ""}`.trim();
  if (name === "WebFetch" || name === "WebSearch") return `NET  ${name}`;
  return `TOOL ${name}`;
}

function StatusLine({ tokens, activity }: { tokens: number; activity: string }) {
  const [t, setT] = useState(0);
  const start = useRef(Date.now());
  useEffect(() => {
    const a = setInterval(() => setT(Math.round((Date.now() - start.current) / 1000)), 1000);
    return () => clearInterval(a);
  }, []);
  const tk = tokens >= 1000 ? `${(tokens / 1000).toFixed(1)}k` : String(tokens);
  return <span style={{ color: "var(--agent)", fontFamily: "var(--font-data)", fontSize: 11 }}>EXECUTING // {t}s // {tk} TOK // {activity.toUpperCase()}</span>;
}

export default function ClaudeChat({ session, onUpdate }: { session: Session; onUpdate: (u: (s: Session) => Session) => Promise<void> }) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [streamText, setStreamText] = useState("");
  const [tokens, setTokens] = useState(0);
  const [activity, setActivity] = useState("thinking");
  const [steps, setSteps] = useState<string[]>([]);
  const [sug, setSug] = useState<Sug[]>([]);
  const [sugKind, setSugKind] = useState<"mention" | "command" | null>(null);
  const [sugIdx, setSugIdx] = useState(0);
  const [commands, setCommands] = useState<Cmd[]>(BUILTIN_COMMANDS);
  const [caps, setCaps] = useState<Caps | null>(null);
  const [showCaps, setShowCaps] = useState(false);
  const [session_cost, setCost] = useState({ usd: 0, tokens: 0 });
  const taRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const mode = session.permissionMode ?? "default";

  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    endRef.current?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
  }, [session.messages, busy, streamText, steps]);

  // Discover commands+skills for the / menu (the panel fetches its own registry).
  useEffect(() => {
    const p = new URLSearchParams(); if (session.folder) p.set("dir", session.folder);
    fetch(`/api/commands?${p}`).then((r) => r.json()).then((d) => setCommands([...BUILTIN_COMMANDS, ...(d.commands ?? [])])).catch(() => setCommands(BUILTIN_COMMANDS));
  }, [session.folder]);

  function tokenTrigger(): { type: "command" | "mention"; query: string } | null {
    const cmd = input.match(/^\/([\w:-]*)$/);
    if (cmd) return { type: "command", query: cmd[1] };
    const upto = input.slice(0, taRef.current?.selectionStart ?? input.length);
    const men = upto.match(/(?:^|\s)@([^\s@]*)$/);
    if (men) return { type: "mention", query: men[1] };
    return null;
  }
  useEffect(() => {
    let live = true;
    const tr = tokenTrigger();
    if (!tr) { setSug([]); setSugKind(null); return; }
    if (tr.type === "command") {
      const q = tr.query.toLowerCase();
      setSug(commands.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 10).map((c) => ({ value: c.name, hint: c.description })));
      setSugKind("command"); setSugIdx(0); return;
    }
    const p = new URLSearchParams({ q: tr.query }); if (session.folder) p.set("dir", session.folder);
    fetch(`/api/files?${p}`).then((r) => r.json()).then((d) => { if (live) { setSug((d.files ?? []).slice(0, 8).map((f: string) => ({ value: f }))); setSugKind("mention"); setSugIdx(0); } }).catch(() => { if (live) setSug([]); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, commands]);

  function applySuggestion(item: Sug) {
    const ta = taRef.current;
    if (sugKind === "command") {
      const next = `/${item.value} `;
      setInput(next); setSug([]); setSugKind(null);
      requestAnimationFrame(() => { ta?.focus(); ta?.setSelectionRange(next.length, next.length); });
      return;
    }
    if (!ta) return;
    const pos = ta.selectionStart ?? input.length;
    const before = input.slice(0, pos).replace(/@([^\s@]*)$/, `@${item.value} `);
    const after = input.slice(pos);
    setInput(before + after); setSug([]); setSugKind(null);
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(before.length, before.length); });
  }

  function pushMsg(role: "user" | "assistant", content: string) {
    void onUpdate((s) => ({ ...s, messages: [...s.messages, { role, content } as Msg] }));
  }

  async function compact() {
    if (busy) return;
    setBusy(true); setError(null); setActivity("compacting"); setStreamText(""); setSteps([]);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch("/api/claude", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: COMPACT_PROMPT, sessionId: session.claudeSessionId, cwd: session.folder || undefined, permissionMode: mode }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error ?? `Failed (${res.status})`); return; }
      const summary = (data.result as string) ?? "";
      await onUpdate((s) => ({ ...s, messages: [...s.messages, { role: "summary", status: "compacted", content: `**Context compacted for the next Claude session. Original turns remain below.**\n\n${summary}` }], claudeSessionId: undefined, compactContext: summary }));
    } catch (e) { if (!(e instanceof DOMException && e.name === "AbortError")) setError(String(e)); } finally { abortRef.current = null; setBusy(false); setActivity("thinking"); }
  }

  async function send() {
    const text = input.trim();
    if (!text || busy) return;

    if (text.startsWith("/")) {
      const cmd = text.slice(1).split(/\s+/)[0];
      if (CLIENT_CMDS.has(cmd)) {
        setInput("");
        if (cmd === "clear") { await onUpdate((s) => ({ ...s, messages: [], claudeSessionId: undefined, compactContext: undefined })); setCost({ usd: 0, tokens: 0 }); return; }
        if (cmd === "help") { pushMsg("assistant", HELP); return; }
        if (cmd === "cost") { pushMsg("assistant", `**This session:** ${session_cost.tokens.toLocaleString()} output tokens · ~$${session_cost.usd.toFixed(4)} of subscription usage (not billed per-token).`); return; }
        if (cmd === "compact") { void compact(); return; }
      }
      // else: passthrough (/model, /effort, /fast, /config, /mcp, skills, custom) → normal send
    }

    const userMessageId = crypto.randomUUID();
    const assistantMessageId = crypto.randomUUID();
    const userMsg: Msg = { id: userMessageId, createdAt: new Date().toISOString(), role: "user", content: text };
    await onUpdate((s) => ({ ...s, messages: [...s.messages, userMsg], title: s.messages.length === 0 ? text.slice(0, 40) : s.title }));
    setInput(""); setBusy(true); setError(null); setSug([]); setStreamText(""); setTokens(0); setActivity("thinking"); setSteps([]);

    let acc = ""; let finalText = ""; let newSessionId: string | undefined;
    let streamReason: "complete" | "aborted" | "error" = "error";
    let fatalMessage: string | null = null;
    const persistOutcome = (reason: "complete" | "aborted" | "error", fatal?: string | null) => {
      const outcome = completeStreamedMessage({ text: finalText || acc, reason, fatal });
      if (!outcome.content) return;
      onUpdate((s) => ({ ...s, messages: [...s.messages, {
        id: assistantMessageId, createdAt: new Date().toISOString(), role: "assistant", content: outcome.content!, ...(outcome.status ? { status: outcome.status } : {}),
      }], claudeSessionId: newSessionId ?? s.claudeSessionId }));
    };
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch("/api/claude", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: text, sessionId: session.claudeSessionId, cwd: session.folder || undefined,
          permissionMode: mode, appendSystem: session.claudeSessionId ? undefined : session.compactContext, stream: true,
          conversationId: session.id, userMessageId, assistantMessageId,
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) { const d = await res.json().catch(() => ({})); throw new Error(d?.error ?? `Failed (${res.status})`); }

      for await (const ev of decodeSse<AgentEvent>(res.body)) {
          if (ev.type === "capabilities") {
            setCaps({ model: ev.model, mcpServers: ev.mcpServers as Caps["mcpServers"], tools: ev.tools, plugins: ev.plugins as Caps["plugins"] });
            setActivity("starting");
          } else if (ev.type === "text") {
            acc += ev.text; setStreamText(acc); setTokens(Math.round(acc.length / 4)); setActivity("responding");
          } else if (ev.type === "tool-call") {
            const label = stepLabel(ev.tool, ev.args as Record<string, unknown>);
            setSteps((current) => (current.includes(label) ? current : [...current, label]));
            setActivity(`using ${ev.tool}`);
          } else if (ev.type === "result") {
            finalText = ev.text ?? finalText;
            newSessionId = ev.sessionId;
            if (ev.tokens) setTokens(ev.tokens);
            setCost((current) => ({ usd: current.usd + (ev.costUsd ?? 0), tokens: current.tokens + ev.tokens }));
          } else if (ev.type === "fatal") {
            fatalMessage = ev.error;
            if (ev.code !== "aborted") setError(ev.error);
          } else if (ev.type === "done") {
            streamReason = ev.reason;
          }
      }
      persistOutcome(streamReason, fatalMessage ?? (streamReason === "error" ? "Stream ended before completion." : null));
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        persistOutcome("aborted");
      } else {
        const message = e instanceof Error ? e.message : String(e);
        setError(message);
        persistOutcome("error", message);
      }
    } finally { abortRef.current = null; setBusy(false); setStreamText(""); }
  }

  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (sug.length) {
      if (e.key === "ArrowDown") { e.preventDefault(); setSugIdx((i) => (i + 1) % sug.length); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setSugIdx((i) => (i - 1 + sug.length) % sug.length); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); applySuggestion(sug[sugIdx]); return; }
      if (e.key === "Escape") { e.preventDefault(); setSug([]); setSugKind(null); return; }
    }
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); }
  }

  return (
    <div className="rf-workspace" style={{ display: "flex", flexDirection: "column", flex: 1, gap: 10, minHeight: 0 }}>
      {/* Toolbar */}
      <div className="rf-command-bar" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <button onClick={() => setShowCaps((v) => !v)} className="rf-button" aria-pressed={showCaps}>
          TOOLS / SERVERS
        </button>
        <button onClick={() => void compact()} disabled={busy} className="rf-button">
          COMPACT CONTEXT
        </button>
        <select value={mode} onChange={(e) => onUpdate((s) => ({ ...s, permissionMode: e.target.value }))} title="Permission mode"
          className="rf-input" style={{ padding: "7px 8px", fontSize: 11, fontFamily: "var(--font-data)" }}>
          {PERMISSION_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        {caps?.model && <span className="data" style={{ marginLeft: "auto" }}>{caps.model}</span>}
      </div>

      <div style={{ display: "flex", flex: 1, gap: 12, minHeight: 0 }}>
        {showCaps && <CapabilitiesPanel folder={session.folder} live={caps} grounding="cli" onInsert={(t) => { setInput(t); taRef.current?.focus(); }} onClose={() => setShowCaps(false)} />}
        <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 10, minHeight: 0, minWidth: 0 }}>
      <div className="panel rf-terminal rf-transcript" style={{ flex: 1, overflowY: "auto", overflowX: "hidden", minWidth: 0, padding: 0, display: "flex", flexDirection: "column" }}>
        <div className="rf-terminal-bar"><span>AGENT.OS // CLAUDE SUBSCRIPTION</span><span style={{ marginLeft: "auto" }}>{caps?.model ?? "CHANNEL READY"}</span></div>
        <div className="rf-transcript__body">
        {session.messages.length === 0 && !busy && (
          <div className="rf-empty-state">
            <div className="rf-empty-state__glyph" aria-hidden="true"><span /></div>
            <p className="rf-kicker">Subscription channel ready</p>
            <h2>Direct command link</h2>
            <p>Use <code>@file</code>, open the command menu with <code>/</code>, or connect capabilities from the systems rack.</p>
            <div className="rf-empty-state__hints"><span>/ commands</span><span>@ files</span><span>off spend meter</span></div>
          </div>
        )}
        {session.messages.map((m, i) => (
          <div key={i} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "min(80%, 720px)", minWidth: 0 }}>
            <p className={`rf-message-label ${m.role === "user" ? "rf-message-label--user" : ""}`}>{m.role === "user" ? "YOU ›" : "CLAUDE ›"}</p>
            <div className={`rf-message ${m.role === "user" ? "rf-message--user" : ""}`} style={{ padding: "8px 12px", fontSize: 14, lineHeight: 1.5, overflowWrap: "anywhere", minWidth: 0, whiteSpace: m.role === "user" ? "pre-wrap" : "normal" }}>
              {m.role === "user" ? m.content : <Markdown>{m.content}</Markdown>}
            </div>
          </div>
        ))}
        {busy && (
          <div style={{ alignSelf: "flex-start", maxWidth: "85%" }}>
            <p className="data" style={{ margin: "0 0 2px" }}><StatusLine tokens={tokens} activity={activity} /></p>
            {steps.length > 0 && (
              <div className="data rf-trace" style={{ margin: "0 0 8px", display: "flex", flexDirection: "column", gap: 2 }}>
                {steps.map((s, i) => <div key={i} style={{ fontFamily: "var(--font-data)" }}>{s}</div>)}
              </div>
            )}
            {streamText && <div className="rf-message" style={{ padding: "8px 12px", fontSize: 14, lineHeight: 1.5, overflowWrap: "anywhere", minWidth: 0, whiteSpace: "pre-wrap" }}>{streamText}<span className="rf-stream-caret" aria-hidden="true" /></div>}
          </div>
        )}
        <div ref={endRef} />
        </div>
      </div>

      {error && <div className="panel" style={{ padding: "8px 12px", borderColor: "var(--agent)", color: "var(--agent)", fontSize: 13 }}>{error}</div>}

      <div className="rf-composer" style={{ position: "relative", alignItems: "flex-end" }}>
        {sug.length > 0 && (
          <div className="panel" style={{ position: "absolute", bottom: "calc(100% + 4px)", left: 0, right: 0, maxHeight: 240, overflowY: "auto", zIndex: 10, padding: 4 }}>
            {sug.map((s, i) => (
              <div key={s.value} onMouseDown={(e) => { e.preventDefault(); applySuggestion(s); }}
                style={{ padding: "5px 8px", borderRadius: 6, cursor: "pointer", background: i === sugIdx ? "var(--bg-raise)" : "transparent", display: "flex", gap: 8, alignItems: "baseline" }}>
                <span style={{ fontFamily: "var(--font-data)", fontSize: 12, color: sugKind === "command" ? "var(--agent)" : "var(--text)" }}>{sugKind === "command" ? `/${s.value}` : s.value}</span>
                {s.hint && <span className="data" style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.hint}</span>}
              </div>
            ))}
          </div>
        )}
        <textarea ref={taRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKey}
          placeholder="Message… @file, / for commands" rows={2}
          aria-label="Instruction" style={{ flex: 1, resize: "none", color: "var(--text)", padding: "10px 6px", font: "inherit", fontSize: 14 }} />
        <button onClick={() => busy ? abortRef.current?.abort(new DOMException("user stopped", "AbortError")) : void send()} disabled={!busy && !input.trim()}
          className={`rf-button ${busy ? "" : "rf-button--primary"}`} style={{ padding: "0 20px", height: 44 }}>{busy ? "Stop" : "Execute"}</button>
      </div>
        </div>
      </div>
    </div>
  );
}

