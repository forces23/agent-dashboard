"use client";
import { useEffect, useRef, useState } from "react";
import Markdown from "./Markdown";
import ClaudeChat from "./ClaudeChat";
import CapabilitiesPanel from "./CapabilitiesPanel";

export type Source = { title: string; url: string };
export type Msg = { role: "user" | "assistant"; content: string; sources?: Source[] };

export type Target =
  | { kind: "auto" }
  | { kind: "subscription" }
  | { kind: "openrouter"; model: string }
  | { kind: "local"; model: string };

export type Session = {
  id: string;
  title: string;
  target: Target;
  messages: Msg[];
  claudeSessionId?: string; // subscription --resume handle
  folder?: string;          // cwd for subscription sessions
  permissionMode?: string;  // subscription chat permission mode
  compactContext?: string;  // /compact summary, seeded into the next fresh session
};

// Curated cloud shortlist (full 338-model browser is a later pass).
export const CLOUD_MODELS = [
  { slug: "google/gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite" },
  { slug: "qwen/qwen3-coder", label: "Qwen3 Coder" },
  { slug: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash" },
  { slug: "anthropic/claude-sonnet-4.6", label: "Claude Sonnet 4.6" },
];

const BARE = new Set(["auto", "subscription"]);
// "Claude API" = Claude via the direct Anthropic API (api.anthropic.com) through
// the agent runtime, so tools work. Needs ANTHROPIC_API_KEY set in .env.
const CLAUDE_API_MODEL = "anthropic-direct/claude-sonnet-4-6";

export function targetToValue(t: Target): string {
  return BARE.has(t.kind) ? t.kind : `${t.kind}:${(t as { model: string }).model}`;
}
export function valueToTarget(v: string): Target {
  if (v === "auto" || v === "subscription") return { kind: v };
  const i = v.indexOf(":");
  const kind = v.slice(0, i);
  const model = v.slice(i + 1);
  return kind === "local" ? { kind: "local", model } : { kind: "openrouter", model };
}
export function targetLabel(t: Target): string {
  if (t.kind === "auto") return "Auto (router)";
  if (t.kind === "subscription") return "Claude (subscription)";
  if (t.kind === "local") return `Local · ${t.model}`;
  if (t.model === CLAUDE_API_MODEL) return "Claude (API)";
  return `Cloud · ${CLOUD_MODELS.find((m) => m.slug === t.model)?.label ?? t.model}`;
}

function toolStep(name: string, input: Record<string, unknown> = {}): string {
  if (name?.includes("__")) return `🔌 ${name.replace("__", ": ")}`;
  if (name === "use_skill") return `📘 skill: ${input?.name ?? ""}`;
  if (name === "run_subagent") return `🤖 subagent: ${input?.name ?? ""}`;
  // memory (brain)
  if (name === "search_brain") return `🧠 memory: "${input?.query ?? ""}"`;
  if (name === "read_note") return `📄 note: ${input?.path ?? ""}`;
  if (name === "remember") return `💾 remember: ${input?.title ?? ""}`;
  // grounding (web)
  if (name === "search_web") return `🌐 web: "${input?.query ?? ""}"`;
  if (name === "fetch_url") return `📰 read: ${input?.url ?? ""}`;
  if (name === "read_feed") return `📡 feed: ${input?.name ?? ""}${input?.query ? ` "${input.query}"` : ""}`;
  return `🔧 ${name}`;
}

// Citations for one answer — retrieved claims carry their URL or aren't asserted.
function Sources({ items }: { items: Source[] }) {
  return (
    <div className="data" style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 2 }}>
      <span style={{ textTransform: "uppercase", letterSpacing: "0.06em" }}>sources</span>
      {items.map((s, i) => (
        <a key={i} href={s.url} target="_blank" rel="noreferrer noopener" title={s.url}
          style={{ color: "var(--text-dim)", fontFamily: "var(--font-data)", textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          ↗ {s.title || s.url}
        </a>
      ))}
    </div>
  );
}

export default function SessionView({
  session, localModels, onUpdate,
}: {
  session: Session;
  localModels: string[];
  onUpdate: (updater: (s: Session) => Session) => void;
}) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [routed, setRouted] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [showCaps, setShowCaps] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [steps, setSteps] = useState<string[]>([]);
  const [liveSources, setLiveSources] = useState<Source[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [session.messages, busy]);

  const kind = session.target.kind;
  const isSub = kind === "subscription";
  const isClaudeApi = kind === "openrouter" && (session.target as { model?: string }).model === CLAUDE_API_MODEL;
  const isClaude = isSub || isClaudeApi;
  const segBtn = (active: boolean) => ({ background: active ? "var(--core)" : "transparent", color: active ? "#0B0E14" : "var(--text-dim)", border: "none", padding: "5px 10px", cursor: "pointer", fontSize: 12, fontWeight: active ? 600 : 400 } as const);

  // Generic send() — routed/cloud/local via the unified agent runtime (/api/agent):
  // MCP tools + skills + subagents for any tool-capable model, streamed with activity.
  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    const userMsg: Msg = { role: "user", content: text };
    onUpdate((s) => ({ ...s, messages: [...s.messages, userMsg], title: s.messages.length === 0 ? text.slice(0, 40) : s.title }));
    const history = [...session.messages, userMsg];
    setInput(""); setBusy(true); setError(null); setStreamText(""); setSteps([]); setLiveSources([]);
    try {
      const model = kind === "auto" ? undefined
        : kind === "local" ? `ollama/${(session.target as { model: string }).model}`
        : (session.target as { model: string }).model;
      const res = await fetch("/api/agent", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, model, folder: session.folder }),
      });
      if (!res.ok || !res.body) { const d = await res.json().catch(() => ({})); setError(d?.error ?? `Failed (${res.status})`); setBusy(false); return; }
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = ""; let acc = "";
      const srcs: Source[] = [];
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf("\n\n")) >= 0) {
          const chunk = buf.slice(0, idx); buf = buf.slice(idx + 2);
          const line = chunk.startsWith("data:") ? chunk.slice(5).trim() : chunk.trim();
          if (!line) continue;
          let ev: Record<string, unknown>; try { ev = JSON.parse(line); } catch { continue; }
          if (ev.type === "text") { acc += ev.text as string; setStreamText(acc); }
          else if (ev.type === "tool-call") { const lbl = toolStep(ev.tool as string, ev.args as Record<string, unknown>); setSteps((st) => (st.includes(lbl) ? st : [...st, lbl])); setRouted(`using ${ev.tool}`); }
          else if (ev.type === "tool-result") {
            const found = (ev.sources as Source[] | undefined) ?? [];
            for (const s of found) if (s?.url && !srcs.some((x) => x.url === s.url)) srcs.push(s);
            if (found.length) setLiveSources([...srcs]);
          }
          else if (ev.type === "fatal") setError(ev.error as string);
        }
      }
      setRouted(model ?? "auto");
      onUpdate((s) => ({ ...s, messages: [...s.messages, { role: "assistant", content: acc || "(no output)", ...(srcs.length ? { sources: srcs } : {}) }] }));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false); setStreamText(""); setLiveSources([]);
    }
  }

  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); }
  }

  async function pickFolder() {
    setPicking(true); setError(null);
    try {
      const res = await fetch("/api/pick-folder", { method: "POST" });
      const data = await res.json();
      if (data.path) onUpdate((s) => ({ ...s, folder: data.path }));
      else if (data.error) setError(data.error);
    } catch (e) {
      setError(String(e));
    } finally {
      setPicking(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", gap: 10, minWidth: 0 }}>
      {/* Shared header: target dropdown + (folder for subscription surfaces) */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <select
          value={targetToValue(session.target)}
          onChange={(e) => onUpdate((s) => ({ ...s, target: valueToTarget(e.target.value) }))}
          style={{ background: "var(--bg-raise)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 8, padding: "6px 10px", font: "inherit", fontSize: 13 }}
        >
          <optgroup label="Router"><option value="auto">Auto (router)</option></optgroup>
          <optgroup label="Subscription">
            <option value="subscription">Claude (subscription)</option>
          </optgroup>
          <optgroup label="Cloud (OpenRouter)">
            {CLOUD_MODELS.map((m) => <option key={m.slug} value={`openrouter:${m.slug}`}>{m.label}</option>)}
          </optgroup>
          <optgroup label="Local (Ollama)">
            {localModels.length === 0 && <option disabled>none found</option>}
            {localModels.map((m) => <option key={m} value={`local:${m}`}>{m}</option>)}
          </optgroup>
        </select>

        {isClaude && (
          <div style={{ display: "flex", border: "1px solid var(--line)", borderRadius: 8, overflow: "hidden" }} title="Claude backend">
            <button onClick={() => onUpdate((s) => ({ ...s, target: { kind: "subscription" } }))} style={segBtn(isSub)}>Subscription</button>
            <button onClick={() => onUpdate((s) => ({ ...s, target: { kind: "openrouter", model: CLAUDE_API_MODEL } }))} style={segBtn(isClaudeApi)}>API</button>
          </div>
        )}

        {!isSub && (
          <button onClick={() => setShowCaps((v) => !v)} className="data" style={{ background: showCaps ? "var(--bg-raise)" : "none", border: "1px solid var(--line)", color: "var(--text)", borderRadius: 8, padding: "5px 10px", cursor: "pointer", fontSize: 12 }}>🧩 tools</button>
        )}
        {isSub && (
          <div style={{ display: "flex", gap: 6, flex: 1, minWidth: 160 }}>
            <input
              value={session.folder ?? ""}
              onChange={(e) => onUpdate((s) => ({ ...s, folder: e.target.value }))}
              placeholder="folder path (optional)"
              style={{ flex: 1, minWidth: 0, background: "var(--bg-raise)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 8, padding: "6px 10px", font: "var(--font-data)", fontSize: 12 }}
            />
            <button onClick={() => void pickFolder()} disabled={picking} title="Choose a folder"
              style={{ background: "var(--bg-raise)", color: "var(--text-dim)", border: "1px solid var(--line)", borderRadius: 8, padding: "0 12px", cursor: picking ? "default" : "pointer", fontSize: 12, whiteSpace: "nowrap" }}>
              {picking ? "choosing…" : "Browse…"}
            </button>
          </div>
        )}
        <span className="data" style={{ marginLeft: "auto" }}>
          {isSub ? "your subscription · off the meter" : (routed ?? "")}
        </span>
      </div>

      {/* Body: Claude subscription chat, or the generic routed chat */}
      {isSub ? (
        <ClaudeChat session={session} onUpdate={onUpdate} />
      ) : (
        <div style={{ display: "flex", flex: 1, gap: 12, minHeight: 0 }}>
          {showCaps && <CapabilitiesPanel folder={session.folder} onInsert={(t) => setInput(t)} />}
          <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 10, minHeight: 0, minWidth: 0 }}>
          <div className="panel" style={{ flex: 1, overflowY: "auto", padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
            {session.messages.length === 0 && <p style={{ color: "var(--text-dim)" }}>Pick a target above and send a message.</p>}
            {session.messages.map((m, i) => (
              <div key={i} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "80%" }}>
                <p className="data" style={{ margin: "0 0 2px", textAlign: m.role === "user" ? "right" : "left" }}>{m.role === "user" ? "you" : "assistant"}</p>
                <div style={{
                  background: m.role === "user" ? "var(--core)" : "var(--bg-raise)",
                  color: m.role === "user" ? "#0B0E14" : "var(--text)",
                  border: m.role === "user" ? "none" : "1px solid var(--line)",
                  borderRadius: 10, padding: "8px 12px", fontSize: 14, lineHeight: 1.5,
                  whiteSpace: m.role === "user" ? "pre-wrap" : "normal",
                }}>
                  {m.role === "user" ? m.content : <Markdown>{m.content}</Markdown>}
                  {m.role === "assistant" && m.sources?.length ? <Sources items={m.sources} /> : null}
                </div>
              </div>
            ))}
            {busy && (
              <div style={{ alignSelf: "flex-start", maxWidth: "85%" }}>
                <p className="data" style={{ margin: "0 0 2px" }}>working…</p>
                {steps.length > 0 && (
                  <div className="data" style={{ margin: "0 0 6px", display: "flex", flexDirection: "column", gap: 2 }}>
                    {steps.map((s, i) => <div key={i} style={{ fontFamily: "var(--font-data)" }}>{s}</div>)}
                  </div>
                )}
                {streamText && (
                  <div style={{ background: "var(--bg-raise)", border: "1px solid var(--line)", borderRadius: 10, padding: "8px 12px", fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>
                    {streamText}
                    {liveSources.length > 0 && <Sources items={liveSources} />}
                  </div>
                )}
              </div>
            )}
            <div ref={endRef} />
          </div>

          {error && <div className="panel" style={{ padding: "8px 12px", borderColor: "var(--agent)", color: "var(--agent)", fontSize: 13 }}>{error}</div>}

          <div style={{ display: "flex", gap: 8 }}>
            <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKey}
              placeholder="Message… (Enter to send, Shift+Enter for newline)" rows={2}
              style={{ flex: 1, resize: "none", background: "var(--bg-raise)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 10, padding: "10px 12px", font: "inherit", fontSize: 14 }}
            />
            <button onClick={() => void send()} disabled={busy || !input.trim()}
              style={{ background: "var(--core)", color: "#0B0E14", border: "none", borderRadius: 10, padding: "0 20px", fontWeight: 600, cursor: busy ? "default" : "pointer", opacity: busy || !input.trim() ? 0.5 : 1 }}>
              Send
            </button>
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
