"use client";
import { useEffect, useRef, useState } from "react";
import Markdown from "./Markdown";
import ClaudeChat from "./ClaudeChat";
import CapabilitiesPanel from "./CapabilitiesPanel";
import ModelPicker from "./ModelPicker";
import { useSessions, EMPTY_RUN } from "./SessionsProvider";

export type Source = { title: string; url: string };
export type Msg = { role: "user" | "assistant"; content: string; sources?: Source[]; images?: string[]; model?: string; category?: string };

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

// Fallback labels only — the picker (ModelPicker.tsx) lists every tool-capable
// model, ranked by grade. Kept so a saved session renders a friendly name instantly.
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

// Shown between the generate_image call and the image arriving — a 30-60s gap that
// would otherwise look like nothing is happening.
function ImageSkeleton() {
  return (
    <div style={{ marginTop: 8 }}>
      <div className="img-skeleton" role="status" aria-label="Generating image">
        <span>generating image…</span>
      </div>
    </div>
  );
}

// Generated images. A tool's return value goes to the model, not the screen, so
// these ride the SSE stream separately and render here.
function Images({ urls }: { urls: string[] }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
      {urls.map((u) => (
        <a key={u} href={u} target="_blank" rel="noreferrer noopener" title="open full size">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={u} alt="generated" style={{ maxWidth: "100%", maxHeight: 420, borderRadius: 10, border: "1px solid var(--line)", display: "block" }} />
        </a>
      ))}
    </div>
  );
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
  const [routed, setRouted] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [showCaps, setShowCaps] = useState(false);
  // The in-flight reply lives in the provider (above the router), so leaving the
  // page and coming back still shows the stream instead of an empty chat.
  const { runs, patchRun, endRun } = useSessions();
  const run = runs[session.id] ?? EMPTY_RUN;
  const { busy, streamText, steps, liveSources, liveImages, pendingImage, error } = {
    ...run, liveSources: run.sources, liveImages: run.images,
  };
  const setError = (e: string | null) => patchRun(session.id, { error: e });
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
    setInput("");
    patchRun(session.id, { busy: true, error: null, streamText: "", steps: [], sources: [], images: [], pendingImage: false });
    const stepList: string[] = [];
    try {
      const model = kind === "auto" ? undefined
        : kind === "local" ? `ollama/${(session.target as { model: string }).model}`
        : (session.target as { model: string }).model;
      const res = await fetch("/api/agent", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, model, folder: session.folder }),
      });
      if (!res.ok || !res.body) { const d = await res.json().catch(() => ({})); patchRun(session.id, { error: d?.error ?? `Failed (${res.status})`, busy: false }); return; }
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = ""; let acc = "";
      const srcs: Source[] = [];
      let usedModel: string | undefined;
      let usedCategory: string | undefined;
      const imgs: string[] = [];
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
          if (ev.type === "model") {
            usedModel = ev.model as string; usedCategory = ev.category as string | undefined;
            patchRun(session.id, { model: usedModel, category: usedCategory });
            setRouted(usedCategory ? `${usedCategory} → ${usedModel}` : (usedModel ?? null));
          }
          else if (ev.type === "text") { acc += ev.text as string; patchRun(session.id, { streamText: acc }); }
          else if (ev.type === "tool-call") {
            const lbl = toolStep(ev.tool as string, ev.args as Record<string, unknown>);
            if (!stepList.includes(lbl)) stepList.push(lbl);
            setRouted(`using ${ev.tool}`);
            patchRun(session.id, { steps: [...stepList], ...(ev.tool === "generate_image" ? { pendingImage: true } : {}) });
          }
          else if (ev.type === "tool-result") {
            const found = (ev.sources as Source[] | undefined) ?? [];
            for (const s of found) if (s?.url && !srcs.some((x) => x.url === s.url)) srcs.push(s);
            const pics = (ev.images as string[] | undefined) ?? [];
            for (const u of pics) if (u && !imgs.includes(u)) imgs.push(u);
            patchRun(session.id, {
              sources: [...srcs], images: [...imgs],
              ...(ev.tool === "generate_image" ? { pendingImage: false } : {}),   // arrived, or failed
            });
          }
          else if (ev.type === "fatal") patchRun(session.id, { error: ev.error as string });
        }
      }
      setRouted(model ?? "auto");
      onUpdate((s) => ({ ...s, messages: [...s.messages, { role: "assistant", content: acc || "(no output)", ...(srcs.length ? { sources: srcs } : {}), ...(imgs.length ? { images: imgs } : {}), ...(usedModel ? { model: usedModel, category: usedCategory } : {}) }] }));
    } catch (e) {
      patchRun(session.id, { error: String(e) });
    } finally {
      endRun(session.id);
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
        <ModelPicker
          target={session.target}
          localModels={localModels}
          onPick={(t) => onUpdate((s) => ({ ...s, target: t }))}
        />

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
          <div className="panel" style={{ flex: 1, overflowY: "auto", overflowX: "hidden", padding: 16, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
            {session.messages.length === 0 && <p style={{ color: "var(--text-dim)" }}>Pick a target above and send a message.</p>}
            {session.messages.map((m, i) => (
              <div key={i} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "min(80%, 720px)", minWidth: 0 }}>
                <p className="data" style={{ margin: "0 0 2px", textAlign: m.role === "user" ? "right" : "left" }}
                  title={m.category ? `routed as "${m.category}"` : undefined}>
                  {m.role === "user" ? "you" : m.model ? `assistant (${m.model})` : "assistant"}
                </p>
                <div style={{
                  background: m.role === "user" ? "var(--core)" : "var(--bg-raise)",
                  color: m.role === "user" ? "#0B0E14" : "var(--text)",
                  border: m.role === "user" ? "none" : "1px solid var(--line)",
                  borderRadius: 10, padding: "8px 12px", fontSize: 14, lineHeight: 1.5,
                  whiteSpace: m.role === "user" ? "pre-wrap" : "normal",
                  // A pasted URL or stack trace must wrap, not widen the page.
                  overflowWrap: "anywhere", minWidth: 0, overflowX: "auto",
                }}>
                  {m.role === "user" ? m.content : <Markdown>{m.content}</Markdown>}
                  {m.role === "assistant" && m.images?.length ? <Images urls={m.images} /> : null}
                  {m.role === "assistant" && m.sources?.length ? <Sources items={m.sources} /> : null}
                </div>
              </div>
            ))}
            {busy && (
              <div style={{ alignSelf: "flex-start", maxWidth: "min(85%, 720px)", minWidth: 0 }}>
                <p className="data" style={{ margin: "0 0 2px" }} title={run.category ? `routed as "${run.category}"` : undefined}>working… {run.model ? `(${run.model})` : ""}</p>
                {steps.length > 0 && (
                  <div className="data" style={{ margin: "0 0 6px", display: "flex", flexDirection: "column", gap: 2 }}>
                    {steps.map((s, i) => <div key={i} style={{ fontFamily: "var(--font-data)", overflowWrap: "anywhere" }}>{s}</div>)}
                  </div>
                )}
                {pendingImage && <ImageSkeleton />}
                {liveImages.length > 0 && <Images urls={liveImages} />}
                {streamText && (
                  <div style={{ background: "var(--bg-raise)", border: "1px solid var(--line)", borderRadius: 10, padding: "8px 12px", fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere", minWidth: 0 }}>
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
