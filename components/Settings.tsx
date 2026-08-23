"use client";
import { useEffect, useState } from "react";
import RoutingSettings from "./RoutingSettings";

type Server = { name: string; target: string; status: string; connected: boolean; source: string; disabled?: boolean };
type Cmd = { name: string; description: string; kind?: string };
type Agent = { name: string; description: string };

const inputStyle = { background: "var(--bg-raise)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 8, padding: "6px 10px", font: "inherit", fontSize: 13 } as const;

// Global registry management — the ONE shared config every model reads.
export default function Settings() {
  const [servers, setServers] = useState<Server[]>([]);
  const [commands, setCommands] = useState<Cmd[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [name, setName] = useState("");
  const [transport, setTransport] = useState<"http" | "sse" | "stdio">("http");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [sysPrompts, setSysPrompts] = useState<{ name: string; content: string }[]>([]);
  const [defaultPrompt, setDefaultPrompt] = useState("");
  const [pName, setPName] = useState("");
  const [pContent, setPContent] = useState("");
  const [tab, setTab] = useState("General");

  function loadServers() { fetch("/api/mcp").then((r) => r.json()).then((d) => setServers(d.servers ?? [])).catch(() => {}); }
  useEffect(() => {
    loadServers();
    fetch("/api/commands").then((r) => r.json()).then((d) => setCommands(d.commands ?? [])).catch(() => {});
    fetch("/api/agents").then((r) => r.json()).then((d) => setAgents(d.agents ?? [])).catch(() => {});
    fetch("/api/settings").then((r) => r.json()).then((d) => { setSysPrompts(d.systemPrompts ?? []); setDefaultPrompt(d.defaultPromptName ?? ""); }).catch(() => {});
  }, []);

  async function saveSettings(prompts: { name: string; content: string }[], def: string) {
    await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ systemPrompts: prompts, defaultPromptName: def || undefined }) });
  }
  async function addPrompt() {
    if (!pName.trim() || !pContent.trim()) return;
    const def = defaultPrompt || pName.trim();
    const next = [...sysPrompts.filter((p) => p.name !== pName.trim()), { name: pName.trim(), content: pContent }];
    setSysPrompts(next); setDefaultPrompt(def); setPName(""); setPContent(""); await saveSettings(next, def);
  }
  async function deletePrompt(n: string) {
    const def = defaultPrompt === n ? "" : defaultPrompt;
    const next = sysPrompts.filter((p) => p.name !== n);
    setSysPrompts(next); setDefaultPrompt(def); await saveSettings(next, def);
  }
  async function chooseDefault(n: string) { setDefaultPrompt(n); await saveSettings(sysPrompts, n); }

  async function addServer() {
    if (!name.trim() || !target.trim()) { setMsg("name and url/command required"); return; }
    setBusy(true); setMsg(null);
    const config = transport === "stdio"
      ? { type: "stdio", command: target.split(" ")[0], args: target.split(" ").slice(1) }
      : { type: transport, url: target };
    try {
      const res = await fetch("/api/mcp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.trim(), config }) });
      if (!res.ok) { setMsg((await res.json())?.error ?? "failed"); return; }
      setName(""); setTarget(""); loadServers();
    } catch (e) { setMsg(String(e)); } finally { setBusy(false); }
  }
  async function removeServer(n: string) {
    setBusy(true);
    try { await fetch(`/api/mcp?name=${encodeURIComponent(n)}`, { method: "DELETE" }); loadServers(); } finally { setBusy(false); }
  }

  // Off, not gone: a disabled server keeps its config but leaves every model's tool set.
  async function toggleServer(n: string, disabled: boolean) {
    setBusy(true);
    try {
      await fetch("/api/mcp", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: n, disabled }) });
      loadServers();
    } finally { setBusy(false); }
  }

  const TABS = ["General", "Routing", "MCP", "Skills & Commands", "Subagents"];

  return (
    <div className="rf-surface rf-settings" style={{ maxWidth: 900, display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="rf-page-header">
        <div className="rf-page-header__copy">
        <p className="rf-kicker">System registry // shared configuration</p>
        <h2 className="rf-page-title">Settings</h2>
        <p className="data" style={{ margin: "4px 0 0" }}>One shared config. Every model — Claude, cloud, local — sees and uses whatever is set up here.</p>
        </div>
        <span className="rf-status rf-status--online">config linked</span>
      </div>

      <div className="rf-tabs" style={{ display: "flex", gap: 4, borderBottom: "1px solid var(--line)" }} aria-label="Settings sections">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={tab === t ? "is-active" : ""} aria-pressed={tab === t}
            style={{ background: "none", border: "none", borderBottom: tab === t ? "2px solid var(--core)" : "2px solid transparent", color: tab === t ? "var(--text)" : "var(--text-dim)", padding: "8px 12px", cursor: "pointer", fontSize: 13, fontWeight: tab === t ? 600 : 400 }}>
            {t}
          </button>
        ))}
      </div>

      {tab === "Routing" && <RoutingSettings />}

      {tab === "MCP" && (
      <section>
        <h3 style={{ fontSize: 15, marginBottom: 8 }}>MCP servers</h3>
        <div className="panel" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
          {servers.length === 0 && <span className="data">none configured yet</span>}
          {servers.map((s) => (
            <div key={s.name} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
              <span style={{ color: s.connected ? "var(--provider)" : "var(--agent)" }}>●</span>
              <b>{s.name}</b>
              <span className="data" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>{s.target}</span>
              <span className="data">{s.source}</span>
              {s.source === "registry" && (
                <button onClick={() => void toggleServer(s.name, !s.disabled)} disabled={busy} title={s.disabled ? "Enable for all models" : "Keep the config, hide the tools"}
                  style={{ ...inputStyle, cursor: "pointer", padding: "2px 8px" }}>{s.disabled ? "enable" : "disable"}</button>
              )}
              {s.source === "registry" && <button onClick={() => removeServer(s.name)} disabled={busy} style={{ ...inputStyle, cursor: "pointer", padding: "2px 8px" }}>remove</button>}
            </div>
          ))}
        </div>
        <div className="rf-form-row" style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
          <label className="rf-field"><span>Server name</span><input value={name} onChange={(e) => setName(e.target.value)} style={{ ...inputStyle, width: 130 }} /></label>
          <label className="rf-field"><span>Transport</span><select value={transport} onChange={(e) => setTransport(e.target.value as "http" | "sse" | "stdio")} style={inputStyle}>
            <option value="http">http</option><option value="sse">sse</option><option value="stdio">stdio</option>
          </select></label>
          <label className="rf-field rf-field--grow"><span>{transport === "stdio" ? "Command and arguments" : "Server URL"}</span><input placeholder={transport === "stdio" ? "command args…" : "https://server/mcp"} value={target} onChange={(e) => setTarget(e.target.value)} style={{ ...inputStyle, width: "100%", minWidth: 200 }} /></label>
          <button onClick={() => void addServer()} disabled={busy} className="rf-button rf-button--primary" style={{ padding: "0 16px" }}>Add</button>
        </div>
        {msg && <p className="data" style={{ color: "var(--agent)", marginTop: 6 }}>{msg}</p>}
        <p className="data" style={{ marginTop: 6 }}>Registry servers work for every model. Account connectors (e.g. Google Drive) stay Claude-only.</p>
      </section>
      )}

      {tab === "General" && (
      <section>
        <h3 style={{ fontSize: 15, marginBottom: 8 }}>System prompts</h3>
        <div className="panel" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
          {sysPrompts.length === 0 && <span className="data">none yet — the default is applied to every non-Claude model</span>}
          {sysPrompts.map((p) => (
            <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
              <input type="radio" name="defprompt" checked={defaultPrompt === p.name} onChange={() => void chooseDefault(p.name)} title="Use as default" />
              <b>{p.name}</b>
              <span className="data" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>{p.content}</span>
              {defaultPrompt === p.name && <span className="data" style={{ color: "var(--provider)" }}>default</span>}
              <button onClick={() => void deletePrompt(p.name)} disabled={busy} style={{ ...inputStyle, cursor: "pointer", padding: "2px 8px" }}>remove</button>
            </div>
          ))}
        </div>
        <div className="rf-form-row" style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
          <label className="rf-field"><span>Prompt name</span><input value={pName} onChange={(e) => setPName(e.target.value)} style={{ ...inputStyle, width: 130 }} /></label>
          <label className="rf-field rf-field--grow"><span>System prompt</span><textarea value={pContent} onChange={(e) => setPContent(e.target.value)} rows={2} style={{ ...inputStyle, width: "100%", minWidth: 240, resize: "vertical" }} /></label>
          <button onClick={() => void addPrompt()} disabled={busy} className="rf-button rf-button--primary" style={{ padding: "0 16px", alignSelf: "flex-start", height: 46 }}>Add</button>
        </div>
        <p className="data" style={{ marginTop: 6 }}>The default system prompt is injected for every model in the unified runtime (cloud/local sessions).</p>
      </section>
      )}

      {tab === "Skills & Commands" && (
      <section>
        <h3 style={{ fontSize: 15, marginBottom: 8 }}>Skills & commands ({commands.length})</h3>
        <div className="panel" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 4, fontSize: 13 }}>
          {commands.length === 0 ? <span className="data">none — add markdown to ~/.claude/skills or .claude/commands</span>
            : commands.map((c) => <div key={c.name}><code>/{c.name}</code> <span className="data">{c.description}</span></div>)}
        </div>
      </section>
      )}

      {tab === "Subagents" && (
      <section>
        <h3 style={{ fontSize: 15, marginBottom: 8 }}>Subagents ({agents.length})</h3>
        <div className="panel" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 4, fontSize: 13 }}>
          {agents.length === 0 ? <span className="data">none — add markdown to ~/.claude/agents</span>
            : agents.map((a) => <div key={a.name}>🤖 <b>{a.name}</b> <span className="data">{a.description}</span></div>)}
        </div>
      </section>
      )}
    </div>
  );
}
