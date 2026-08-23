"use client";
import { useEffect, useRef, useState } from "react";
import Markdown from "./Markdown";
import ClaudeChat from "./ClaudeChat";
import CapabilitiesPanel from "./CapabilitiesPanel";
import ModelPicker from "./ModelPicker";
import { useSessions, EMPTY_RUN } from "./SessionsProvider";
import { composerTrigger, GENERIC_COMMANDS } from "@/lib/composer-suggestions";
import { completeStreamedMessage, decodeSse, type AgentEvent } from "@/lib/agent-events";
import { estimateTokens } from "@/lib/context-planner";

export type Source = { title: string; url: string };
export type Msg = { id?: string; ordinal?: number; createdAt?: string; role: "user" | "assistant" | "system" | "summary"; content: string; status?: "error" | "aborted" | "compacted"; sources?: Source[]; images?: string[]; model?: string; category?: string };
type Cmd = { name: string; description: string };
type Sug = { value: string; hint?: string };
const PICK_WORKSPACE = "__pick_workspace__";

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
  contextBudgetTokens?: number;
  createdAt?: string;
  updatedAt?: string;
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
  if (name?.includes("__")) return `MCP  ${name.replace("__", " / ")}`;
  if (name === "use_skill") return `SKILL  ${input?.name ?? ""}`;
  if (name === "run_subagent") return `AGENT  ${input?.name ?? ""}`;
  // memory (brain)
  if (name === "search_brain") return `MEM  SEARCH "${input?.query ?? ""}"`;
  if (name === "read_note") return `MEM  READ ${input?.path ?? ""}`;
  if (name === "remember") return `MEM  WRITE ${input?.title ?? ""}`;
  // grounding (web)
  if (name === "search_web") return `NET  SEARCH "${input?.query ?? ""}"`;
  if (name === "fetch_url") return `NET  READ ${input?.url ?? ""}`;
  if (name === "read_feed") return `FEED ${input?.name ?? ""}${input?.query ? ` "${input.query}"` : ""}`;
  return `TOOL ${name}`;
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
  onUpdate: (updater: (s: Session) => Session) => Promise<void>;
}) {
  const [input, setInput] = useState("");
  const [routed, setRouted] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [showCaps, setShowCaps] = useState(false);
  const [commands, setCommands] = useState<Cmd[]>([...GENERIC_COMMANDS]);
  const [sug, setSug] = useState<Sug[]>([]);
  const [sugKind, setSugKind] = useState<"mention" | "command" | null>(null);
  const [sugIdx, setSugIdx] = useState(0);
  const [usage, setUsage] = useState<{ calls: number; promptTokens: number; completionTokens: number; costUsd: number; costKind: string; contextEstimatedTokens: number; contextBudgetTokens: number } | null>(null);
  // The in-flight reply lives in the provider (above the router), so leaving the
  // page and coming back still shows the stream instead of an empty chat.
  const { runs, patchRun, endRun, setRunController, abortRun } = useSessions();
  const run = runs[session.id] ?? EMPTY_RUN;
  const { busy, streamText, steps, liveSources, liveImages, pendingImage, error } = {
    ...run, liveSources: run.sources, liveImages: run.images,
  };
  const setError = (e: string | null) => patchRun(session.id, { error: e });
  const taRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    endRef.current?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
  }, [session.messages, busy]);

  useEffect(() => {
    fetch(`/api/sessions/${session.id}/usage`).then((response) => response.ok ? response.json() : null).then(setUsage).catch(() => setUsage(null));
  }, [session.id, session.messages.length, busy]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (session.folder) params.set("dir", session.folder);
    fetch(`/api/commands?${params}`).then((response) => response.json()).then((data) => {
      const custom = (data.commands ?? []).filter((command: Cmd) => !GENERIC_COMMANDS.some((builtin) => builtin.name === command.name));
      setCommands([...GENERIC_COMMANDS, ...custom]);
    }).catch(() => setCommands([...GENERIC_COMMANDS]));
  }, [session.folder]);

  useEffect(() => {
    let live = true;
    const trigger = composerTrigger(input, taRef.current?.selectionStart ?? input.length);
    if (!trigger) { setSug([]); setSugKind(null); return; }
    if (trigger.type === "command") {
      const query = trigger.query.toLowerCase();
      setSug(commands.filter((command) => command.name.toLowerCase().includes(query)).slice(0, 10).map((command) => ({ value: command.name, hint: command.description })));
      setSugKind("command"); setSugIdx(0); return;
    }
    if (!session.folder) {
      setSug([{ value: PICK_WORKSPACE, hint: "Choose a workspace before searching files" }]);
      setSugKind("mention"); setSugIdx(0); return;
    }
    const params = new URLSearchParams({ q: trigger.query });
    params.set("dir", session.folder);
    fetch(`/api/files?${params}`).then((response) => response.json()).then((data) => {
      if (live) { setSug((data.files ?? []).slice(0, 8).map((file: string) => ({ value: file }))); setSugKind("mention"); setSugIdx(0); }
    }).catch(() => { if (live) setSug([]); });
    return () => { live = false; };
  }, [input, commands, session.folder]);

  function applySuggestion(item: Sug) {
    const textarea = taRef.current;
    if (item.value === PICK_WORKSPACE) {
      setSug([]); setSugKind(null); void pickFolder();
      return;
    }
    if (sugKind === "command") {
      const next = `/${item.value} `;
      setInput(next); setSug([]); setSugKind(null);
      requestAnimationFrame(() => { textarea?.focus(); textarea?.setSelectionRange(next.length, next.length); });
      return;
    }
    if (!textarea) return;
    const cursor = textarea.selectionStart ?? input.length;
    const before = input.slice(0, cursor).replace(/@([^\s@]*)$/, `@${item.value} `);
    const after = input.slice(cursor);
    setInput(before + after); setSug([]); setSugKind(null);
    requestAnimationFrame(() => { textarea.focus(); textarea.setSelectionRange(before.length, before.length); });
  }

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
    if (text === "/clear") {
      setInput(""); setSug([]); endRun(session.id);
      await onUpdate((current) => ({ ...current, messages: [] }));
      return;
    }
    if (text === "/tools") {
      setInput(""); setSug([]); setShowCaps(true);
      return;
    }
    if (text === "/help") {
      setInput(""); setSug([]);
      const help = [
        "**Composer commands**",
        "- `/clear` clears this conversation",
        "- `/tools` opens the shared systems rack",
        "- Type `/` to browse built-in and registered commands",
        "- Type `@` followed by a path to attach a file reference",
      ].join("\n");
      await onUpdate((current) => ({ ...current, messages: [...current.messages, { role: "assistant", content: help }] }));
      return;
    }
    const userMessageId = crypto.randomUUID();
    const userMsg: Msg = { id: userMessageId, createdAt: new Date().toISOString(), role: "user", content: text };
    const assistantMessageId = crypto.randomUUID();
    await onUpdate((s) => ({ ...s, messages: [...s.messages, userMsg], title: s.messages.length === 0 ? text.slice(0, 40) : s.title }));
    const history = [...session.messages, userMsg];
    setInput("");
    patchRun(session.id, { busy: true, error: null, streamText: "", steps: [], sources: [], images: [], pendingImage: false });
    const stepList: string[] = [];
    const controller = new AbortController();
    setRunController(session.id, controller);
    let acc = "";
    const srcs: Source[] = [];
    const imgs: string[] = [];
    let usedModel: string | undefined;
    let usedCategory: string | undefined;
    let streamReason: "complete" | "aborted" | "error" = "error";
    let fatalMessage: string | null = null;
    const persistOutcome = (reason: "complete" | "aborted" | "error", fatal?: string | null) => {
      const outcome = completeStreamedMessage({ text: acc, reason, fatal });
      if (!outcome.content) return;
      onUpdate((s) => ({ ...s, messages: [...s.messages, {
        id: assistantMessageId, createdAt: new Date().toISOString(), role: "assistant", content: outcome.content!, ...(outcome.status ? { status: outcome.status } : {}),
        ...(srcs.length ? { sources: srcs } : {}), ...(imgs.length ? { images: imgs } : {}),
        ...(usedModel ? { model: usedModel, category: usedCategory } : {}),
      }] }));
    };
    try {
      const model = kind === "auto" ? undefined
        : kind === "local" ? `ollama/${(session.target as { model: string }).model}`
        : (session.target as { model: string }).model;
      const res = await fetch("/api/agent", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.map(({ role, content }) => ({ role: role === "summary" ? "system" : role, content })), model, folder: session.folder, conversationId: session.id, userMessageId, assistantMessageId }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) { const d = await res.json().catch(() => ({})); throw new Error(d?.error ?? `Failed (${res.status})`); }
      for await (const ev of decodeSse<AgentEvent>(res.body)) {
          if (ev.type === "model") {
            usedModel = ev.model; usedCategory = ev.category;
            patchRun(session.id, { model: usedModel, category: usedCategory });
            setRouted(usedCategory ? `${usedCategory} → ${usedModel}` : (usedModel ?? null));
          }
          else if (ev.type === "retry") {
            const label = `ROUTE retry ${ev.from} → ${ev.to}`;
            if (!stepList.includes(label)) stepList.push(label);
            patchRun(session.id, { steps: [...stepList] });
            setRouted(`retrying → ${ev.to}`);
          }
          else if (ev.type === "text") { acc += ev.text; patchRun(session.id, { streamText: acc }); }
          else if (ev.type === "tool-call") {
            const lbl = toolStep(ev.tool, ev.args as Record<string, unknown>);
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
          else if (ev.type === "fatal") {
            fatalMessage = ev.error;
            if (ev.code !== "aborted") patchRun(session.id, { error: ev.error });
          }
          else if (ev.type === "done") streamReason = ev.reason;
      }
      setRouted(model ?? "auto");
      persistOutcome(streamReason, fatalMessage ?? (streamReason === "error" ? "Stream ended before completion." : null));
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") persistOutcome("aborted");
      else {
        const message = e instanceof Error ? e.message : String(e);
        patchRun(session.id, { error: message });
        persistOutcome("error", message);
      }
    } finally {
      endRun(session.id);
    }
  }

  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (sug.length) {
      if (e.key === "ArrowDown") { e.preventDefault(); setSugIdx((index) => (index + 1) % sug.length); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setSugIdx((index) => (index - 1 + sug.length) % sug.length); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); applySuggestion(sug[sugIdx]); return; }
      if (e.key === "Escape") { e.preventDefault(); setSug([]); setSugKind(null); return; }
    }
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

  async function compactDurableContext() {
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${session.id}/compact`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keepRecent: 8 }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Context compaction failed.");
      onUpdate(() => data.session as Session);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }

  return (
    <div className="rf-workspace" style={{ display: "flex", flexDirection: "column", height: "100%", gap: 10, minWidth: 0 }}>
      {/* Shared header: target dropdown + (folder for subscription surfaces) */}
      <div className="rf-command-bar" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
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
          <>
            <button onClick={() => setShowCaps((v) => !v)} className="rf-button" aria-pressed={showCaps}>TOOLS / SERVERS</button>
            <button onClick={() => void pickFolder()} disabled={picking} className="rf-button" title={session.folder ?? "Choose a workspace folder for file tools and @ mentions"}>
              {picking ? "CHOOSING…" : session.folder ? `WORKSPACE / ${session.folder.split("/").filter(Boolean).at(-1)}` : "WORKSPACE / SELECT"}
            </button>
            <button onClick={() => void compactDurableContext()} disabled={busy || session.messages.length <= 8} className="rf-button" title="Summarize older turns while preserving full history">COMPACT</button>
          </>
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
          {isSub ? "your subscription · off the meter" : `CTX ~${(usage?.contextEstimatedTokens ?? session.messages.reduce((sum, message) => sum + estimateTokens(message.content), 0)).toLocaleString()} / ${(usage?.contextBudgetTokens ?? session.contextBudgetTokens ?? 64_000).toLocaleString()} · TOK ${((usage?.promptTokens ?? 0) + (usage?.completionTokens ?? 0)).toLocaleString()}${usage?.costUsd ? ` · $${usage.costUsd.toFixed(4)} ${usage.costKind}` : " · cost unavailable"}${routed ? ` · ${routed}` : ""}`}
        </span>
      </div>

      {/* Body: Claude subscription chat, or the generic routed chat */}
      {isSub ? (
        <ClaudeChat session={session} onUpdate={onUpdate} />
      ) : (
        <div style={{ display: "flex", flex: 1, gap: 12, minHeight: 0 }}>
          {showCaps && <CapabilitiesPanel folder={session.folder} onInsert={(t) => setInput(t)} onClose={() => setShowCaps(false)} />}
          <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 10, minHeight: 0, minWidth: 0 }}>
          <div className="panel rf-terminal rf-transcript" style={{ flex: 1, overflowY: "auto", overflowX: "hidden", padding: 0, display: "flex", flexDirection: "column", minWidth: 0 }}>
            <div className="rf-terminal-bar"><span>AGENT.OS // SESSION CHANNEL</span><span style={{ marginLeft: "auto" }}>{routed ?? targetLabel(session.target)}</span></div>
            <div className="rf-transcript__body">
            {session.messages.length === 0 && (
              <div className="rf-empty-state">
                <div className="rf-empty-state__glyph" aria-hidden="true"><span /></div>
                <p className="rf-kicker">Channel ready</p>
                <h2>Issue your first instruction</h2>
                <p>Choose a model channel, open the systems rack if needed, then enter a task below.</p>
                <div className="rf-empty-state__hints"><span>/ commands</span><span>@ files</span><span>TOOLS capabilities</span></div>
              </div>
            )}
            {session.messages.map((m, i) => (
              <div key={i} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "min(80%, 720px)", minWidth: 0 }}>
                <p className={`rf-message-label ${m.role === "user" ? "rf-message-label--user" : ""}`}
                  title={m.category ? `routed as "${m.category}"` : undefined}>
                  {m.role === "user" ? "YOU ›" : m.role === "summary" ? "CONTEXT SUMMARY ›" : m.model ? `AGENT › ${m.model}` : "AGENT ›"}
                </p>
                <div className={`rf-message ${m.role === "user" ? "rf-message--user" : ""}`} style={{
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
                <p className="rf-message-label" title={run.category ? `routed as "${run.category}"` : undefined}>AGENT › EXECUTING {run.model ? `// ${run.model}` : ""}</p>
                {steps.length > 0 && (
                  <div className="data rf-trace" style={{ margin: "0 0 8px", display: "flex", flexDirection: "column", gap: 2 }}>
                    {steps.map((s, i) => <div key={i} style={{ fontFamily: "var(--font-data)", overflowWrap: "anywhere" }}>{s}</div>)}
                  </div>
                )}
                {pendingImage && <ImageSkeleton />}
                {liveImages.length > 0 && <Images urls={liveImages} />}
                {streamText && (
                  <div className="rf-message" style={{ padding: "8px 12px", fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere", minWidth: 0 }}>
                    {streamText}<span className="rf-stream-caret" aria-hidden="true" />
                    {liveSources.length > 0 && <Sources items={liveSources} />}
                  </div>
                )}
              </div>
            )}
            <div ref={endRef} />
            </div>
          </div>

          {error && <div className="panel" style={{ padding: "8px 12px", borderColor: "var(--agent)", color: "var(--agent)", fontSize: 13 }}>{error}</div>}

          <div className="rf-composer" style={{ position: "relative", alignItems: "flex-end" }}>
            {sug.length > 0 && (
              <div className="panel rf-suggestion-menu" role="listbox" aria-label={sugKind === "command" ? "Command suggestions" : "File suggestions"}>
                {sug.map((suggestion, index) => (
                  <div key={suggestion.value} role="option" aria-selected={index === sugIdx} onMouseDown={(event) => { event.preventDefault(); applySuggestion(suggestion); }}
                    className={index === sugIdx ? "is-active" : ""}>
                    <span>{suggestion.value === PICK_WORKSPACE ? "SELECT WORKSPACE…" : sugKind === "command" ? `/${suggestion.value}` : suggestion.value}</span>
                    {suggestion.hint && <small>{suggestion.hint}</small>}
                  </div>
                ))}
              </div>
            )}
            <textarea ref={taRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKey}
              placeholder="Message… @file, / for commands" rows={2}
              aria-label="Instruction" style={{ flex: 1, resize: "none", color: "var(--text)", padding: "10px 6px", font: "inherit", fontSize: 14 }}
            />
            <button onClick={() => busy ? abortRun(session.id) : void send()} disabled={!busy && !input.trim()}
              className={`rf-button ${busy ? "" : "rf-button--primary"}`} style={{ padding: "0 20px" }}>
              {busy ? "Stop" : "Execute"}
            </button>
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
