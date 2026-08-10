"use client";
import { useEffect, useRef, useState } from "react";
import Markdown from "./Markdown";
import CapabilitiesPanel, { type Caps } from "./CapabilitiesPanel";
import type { Session, Msg } from "./SessionView";

type Sug = { value: string; hint?: string };
type Cmd = { name: string; description: string; kind?: string };

const PERMISSION_MODES = ["default", "acceptEdits", "plan", "bypassPermissions"];
const WORDS = ["Swooping", "Pondering", "Noodling", "Conjuring", "Percolating", "Ruminating", "Finagling", "Marinating", "Cogitating", "Scheming", "Tinkering", "Vibing"];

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
  "MCP servers, skills, and subagents all work here — open **🧩 tools** to see what's available. To let Claude actually use tools, set the permission dropdown to `acceptEdits` or `bypassPermissions`.",
].join("\n");

function stepLabel(name: string, input: Record<string, unknown> = {}): string {
  if (name?.startsWith("mcp__")) { const p = name.split("__"); return `🔌 ${p[1]}: ${p.slice(2).join(".")}`; }
  const f = (input.file_path as string) || (input.path as string) || "";
  if (name === "Read") return `📄 Read ${f}`;
  if (name === "Edit" || name === "Write" || name === "MultiEdit") return `✏️ ${name} ${f}`;
  if (name === "Bash") return `💻 ${String(input.command ?? "").slice(0, 60)}`;
  if (name === "Task") return `🤖 subagent ${(input.subagent_type as string) ?? ""}`.trim();
  if (name === "WebFetch" || name === "WebSearch") return `🌐 ${name}`;
  return `🔧 ${name}`;
}

function StatusLine({ tokens, activity }: { tokens: number; activity: string }) {
  const [t, setT] = useState(0);
  const [word, setWord] = useState(WORDS[0]);
  const start = useRef(Date.now());
  useEffect(() => {
    setWord(WORDS[Math.floor(Math.random() * WORDS.length)]);
    const a = setInterval(() => setT(Math.round((Date.now() - start.current) / 1000)), 1000);
    const b = setInterval(() => setWord(WORDS[Math.floor(Math.random() * WORDS.length)]), 3000);
    return () => { clearInterval(a); clearInterval(b); };
  }, []);
  const tk = tokens >= 1000 ? `${(tokens / 1000).toFixed(1)}k` : String(tokens);
  return <span style={{ color: "var(--agent)", fontFamily: "var(--font-data)", fontSize: 12 }}>✳ {word}… ({t}s · ↓ {tk} tokens · {activity})</span>;
}

export default function ClaudeChat({ session, onUpdate }: { session: Session; onUpdate: (u: (s: Session) => Session) => void }) {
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
  const mode = session.permissionMode ?? "default";

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [session.messages, busy, streamText, steps]);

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
    onUpdate((s) => ({ ...s, messages: [...s.messages, { role, content } as Msg] }));
  }

  async function compact() {
    if (busy) return;
    setBusy(true); setError(null); setActivity("compacting"); setStreamText(""); setSteps([]);
    try {
      const res = await fetch("/api/claude", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: COMPACT_PROMPT, sessionId: session.claudeSessionId, cwd: session.folder || undefined, permissionMode: mode }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error ?? `Failed (${res.status})`); return; }
      const summary = (data.result as string) ?? "";
      onUpdate((s) => ({ ...s, messages: [{ role: "assistant", content: `🗜️ **Context compacted.**\n\n${summary}` }], claudeSessionId: undefined, compactContext: summary }));
    } catch (e) { setError(String(e)); } finally { setBusy(false); setActivity("thinking"); }
  }

  async function send() {
    const text = input.trim();
    if (!text || busy) return;

    if (text.startsWith("/")) {
      const cmd = text.slice(1).split(/\s+/)[0];
      if (CLIENT_CMDS.has(cmd)) {
        setInput("");
        if (cmd === "clear") { onUpdate((s) => ({ ...s, messages: [], claudeSessionId: undefined, compactContext: undefined })); setCost({ usd: 0, tokens: 0 }); return; }
        if (cmd === "help") { pushMsg("assistant", HELP); return; }
        if (cmd === "cost") { pushMsg("assistant", `**This session:** ${session_cost.tokens.toLocaleString()} output tokens · ~$${session_cost.usd.toFixed(4)} of subscription usage (not billed per-token).`); return; }
        if (cmd === "compact") { void compact(); return; }
      }
      // else: passthrough (/model, /effort, /fast, /config, /mcp, skills, custom) → normal send
    }

    const userMsg: Msg = { role: "user", content: text };
    onUpdate((s) => ({ ...s, messages: [...s.messages, userMsg], title: s.messages.length === 0 ? text.slice(0, 40) : s.title }));
    setInput(""); setBusy(true); setError(null); setSug([]); setStreamText(""); setTokens(0); setActivity("thinking"); setSteps([]);

    let acc = ""; let finalText = ""; let newSessionId: string | undefined;
    try {
      const res = await fetch("/api/claude", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: text, sessionId: session.claudeSessionId, cwd: session.folder || undefined,
          permissionMode: mode, appendSystem: session.claudeSessionId ? undefined : session.compactContext, stream: true,
        }),
      });
      if (!res.ok || !res.body) { const d = await res.json().catch(() => ({})); setError(d?.error ?? `Failed (${res.status})`); setBusy(false); return; }

      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = "";
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf("\n\n")) >= 0) {
          const chunk = buf.slice(0, idx); buf = buf.slice(idx + 2);
          const line = chunk.startsWith("data:") ? chunk.slice(5).trim() : chunk.trim();
          if (!line) continue;
          let ev: Record<string, unknown>; try { ev = JSON.parse(line); } catch { continue; }

          if (ev.type === "system" && ev.subtype === "init") {
            setCaps({ model: ev.model as string, mcpServers: ev.mcp_servers as Caps["mcpServers"], tools: ev.tools as string[], plugins: ev.plugins as Caps["plugins"] });
            setActivity("starting");
          } else if (ev.type === "stream_event") {
            const e = ev.event as { type?: string; delta?: { type?: string; text?: string }; content_block?: { type?: string; name?: string } } | undefined;
            if (e?.type === "content_block_delta" && e.delta?.type === "text_delta" && e.delta.text) {
              acc += e.delta.text; setStreamText(acc); setTokens(Math.round(acc.length / 4)); setActivity("responding");
            }
          } else if (ev.type === "assistant") {
            const blocks = (ev.message as { content?: { type?: string; name?: string; input?: Record<string, unknown> }[] } | undefined)?.content ?? [];
            if (ev.parent_tool_use_id) setActivity("subagent working");
            for (const b of blocks) {
              if (b.type === "tool_use" && b.name) {
                const label = stepLabel(b.name, b.input);
                setSteps((st) => (st.includes(label) ? st : [...st, label]));
                setActivity(`using ${b.name}`);
              }
            }
          } else if (ev.type === "result") {
            finalText = (ev.result as string) ?? finalText;
            newSessionId = ev.session_id as string | undefined;
            const usage = ev.usage as { output_tokens?: number } | undefined;
            if (usage?.output_tokens) setTokens(usage.output_tokens);
            const cost = ev.total_cost_usd as number | undefined;
            setCost((c) => ({ usd: c.usd + (cost ?? 0), tokens: c.tokens + (usage?.output_tokens ?? 0) }));
          } else if (ev.type === "fatal") {
            setError(ev.error as string);
          }
        }
      }
      onUpdate((s) => ({ ...s, messages: [...s.messages, { role: "assistant", content: finalText || acc || "(no output)" }], claudeSessionId: newSessionId ?? s.claudeSessionId }));
    } catch (e) { setError(String(e)); } finally { setBusy(false); setStreamText(""); }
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
    <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 10, minHeight: 0 }}>
      {/* Toolbar */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <button onClick={() => setShowCaps((v) => !v)} className="data" style={{ background: showCaps ? "var(--bg-raise)" : "none", border: "1px solid var(--line)", color: "var(--text)", borderRadius: 8, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
          🧩 tools & servers
        </button>
        <button onClick={() => void compact()} disabled={busy} className="data" style={{ background: "none", border: "1px solid var(--line)", color: "var(--text-dim)", borderRadius: 8, padding: "4px 10px", cursor: busy ? "default" : "pointer", fontSize: 12 }}>
          🗜️ compact
        </button>
        <select value={mode} onChange={(e) => onUpdate((s) => ({ ...s, permissionMode: e.target.value }))} title="Permission mode"
          style={{ background: "var(--bg-raise)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 8, padding: "4px 8px", fontSize: 12 }}>
          {PERMISSION_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        {caps?.model && <span className="data" style={{ marginLeft: "auto" }}>{caps.model}</span>}
      </div>

      <div style={{ display: "flex", flex: 1, gap: 12, minHeight: 0 }}>
        {showCaps && <CapabilitiesPanel folder={session.folder} live={caps} grounding="cli" onInsert={(t) => { setInput(t); taRef.current?.focus(); }} />}
        <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 10, minHeight: 0, minWidth: 0 }}>
      <div className="panel" style={{ flex: 1, overflowY: "auto", overflowX: "hidden", minWidth: 0, padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
        {session.messages.length === 0 && !busy && (
          <p style={{ color: "var(--text-dim)" }}>Your Claude subscription. <code>@file</code>, <code>/</code> for commands, <code>🧩 tools</code> for MCP/skills/agents. Off the spend meter.</p>
        )}
        {session.messages.map((m, i) => (
          <div key={i} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "min(80%, 720px)", minWidth: 0 }}>
            <p className="data" style={{ margin: "0 0 2px", textAlign: m.role === "user" ? "right" : "left" }}>{m.role === "user" ? "you" : "claude"}</p>
            <div style={{ background: m.role === "user" ? "var(--agent)" : "var(--bg-raise)", color: m.role === "user" ? "#0B0E14" : "var(--text)", border: m.role === "user" ? "none" : "1px solid var(--line)", borderRadius: 10, padding: "8px 12px", fontSize: 14, lineHeight: 1.5, overflowWrap: "anywhere", minWidth: 0, whiteSpace: m.role === "user" ? "pre-wrap" : "normal" }}>
              {m.role === "user" ? m.content : <Markdown>{m.content}</Markdown>}
            </div>
          </div>
        ))}
        {busy && (
          <div style={{ alignSelf: "flex-start", maxWidth: "85%" }}>
            <p className="data" style={{ margin: "0 0 2px" }}><StatusLine tokens={tokens} activity={activity} /></p>
            {steps.length > 0 && (
              <div className="data" style={{ margin: "0 0 6px", display: "flex", flexDirection: "column", gap: 2 }}>
                {steps.map((s, i) => <div key={i} style={{ fontFamily: "var(--font-data)" }}>{s}</div>)}
              </div>
            )}
            {streamText && <div style={{ background: "var(--bg-raise)", border: "1px solid var(--line)", borderRadius: 10, padding: "8px 12px", fontSize: 14, lineHeight: 1.5, overflowWrap: "anywhere", minWidth: 0, whiteSpace: "pre-wrap" }}>{streamText}</div>}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && <div className="panel" style={{ padding: "8px 12px", borderColor: "var(--agent)", color: "var(--agent)", fontSize: 13 }}>{error}</div>}

      <div style={{ position: "relative", display: "flex", gap: 8, alignItems: "flex-end" }}>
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
          style={{ flex: 1, resize: "none", background: "var(--bg-raise)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 10, padding: "10px 12px", font: "inherit", fontSize: 14 }} />
        <button onClick={() => void send()} disabled={busy || !input.trim()}
          style={{ background: "var(--agent)", color: "#0B0E14", border: "none", borderRadius: 10, padding: "0 20px", fontWeight: 600, cursor: busy ? "default" : "pointer", opacity: busy || !input.trim() ? 0.5 : 1, height: 44 }}>Send</button>
      </div>
        </div>
      </div>
    </div>
  );
}

