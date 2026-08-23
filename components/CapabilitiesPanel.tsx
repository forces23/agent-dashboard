"use client";
import { useEffect, useState } from "react";

export type Caps = { model?: string; mcpServers?: { name: string; status?: string }[]; tools?: string[]; plugins?: { name: string }[] };
type Mcp = { name: string; status?: string; connected?: boolean };
type Cmd = { name: string; description: string; kind?: string };
type Agent = { name: string; description: string };
type Grounding = { provider: string; configured: boolean; feeds: { name: string; note: string }[]; usedToday: number; dailyLimit: number };

// Shared, self-fetching view of the GLOBAL tool registry — MCP servers, skills &
// commands, subagents — that every model can see. `live` optionally overlays the
// current model + plugins from a Claude system/init event. `onInsert` lets a
// clicked skill drop into the chat input.
export default function CapabilitiesPanel({ folder, live, onInsert, onClose, grounding = "tools" }: {
  folder?: string;
  live?: Caps | null;
  onInsert?: (text: string) => void;
  onClose?: () => void;
  /** Which grounding this surface actually uses: our tools, or the claude CLI's own. */
  grounding?: "tools" | "cli";
}) {
  const [mcp, setMcp] = useState<Mcp[]>([]);
  const [commands, setCommands] = useState<Cmd[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [ground, setGround] = useState<Grounding | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(); if (folder) p.set("dir", folder);
    fetch(`/api/commands?${p}`).then((r) => r.json()).then((d) => setCommands(d.commands ?? [])).catch(() => {});
    fetch(`/api/agents?${p}`).then((r) => r.json()).then((d) => setAgents(d.agents ?? [])).catch(() => {});
  }, [folder]);
  useEffect(() => { fetch("/api/mcp").then((r) => r.json()).then((d) => setMcp(d.servers ?? [])).catch(() => {}); }, []);
  useEffect(() => { if (grounding === "tools") fetch("/api/grounding").then((r) => r.json()).then(setGround).catch(() => {}); }, [grounding]);

  const mcpList = mcp.length ? mcp : (live?.mcpServers ?? []).map((m) => ({ name: m.name, status: m.status, connected: /connected/i.test(m.status ?? "") }));

  return (
    <aside className="panel rf-capabilities" style={{ padding: 12, width: 220, flexShrink: 0, overflowY: "auto", display: "flex", flexDirection: "column", gap: 14, fontSize: 12 }} aria-label="Systems rack">
      <div className="rf-terminal-bar" style={{ margin: "-12px -12px 0" }}>
        <span>SYSTEMS RACK</span>
        {onClose && <button type="button" className="rf-capabilities__close" onClick={onClose} aria-label="Close systems rack">CLOSE ×</button>}
      </div>
      <Section title="Grounding">
        {grounding === "cli" ? (
          <div title="The claude CLI does its own web search; the shared runtime's tools are skipped here.">
            <span style={{ color: "var(--provider)" }}>●</span> claude CLI search
          </div>
        ) : ground === null ? <Dim>…</Dim> : (
          <>
            <div title={ground.configured ? `search_web via ${ground.provider}` : "Set SEARCH_PROVIDER + an API key in .env"}>
              <span style={{ color: ground.configured ? "var(--provider)" : "var(--agent)" }}>●</span> web: {ground.configured ? ground.provider : "off"}
            </div>
            {ground.configured && <div style={{ fontFamily: "var(--font-data)" }}>{ground.usedToday}/{ground.dailyLimit} today</div>}
            {ground.feeds.map((f) => <div key={f.name} title={f.note}><span className="rf-cap-code">FEED</span> {f.name}</div>)}
          </>
        )}
      </Section>
      <Section title={`MCP servers (${mcpList.length})`}>
        {mcpList.length === 0 ? <Dim>none — add in Settings</Dim> : mcpList.map((m) => (
          <div key={m.name}><span style={{ color: m.connected ? "var(--provider)" : "var(--agent)" }}>●</span> {m.name}</div>
        ))}
      </Section>
      <Section title={`Skills & commands (${commands.length})`}>
        {commands.length === 0 ? <Dim>none</Dim> : commands.map((c) => (
          <div key={c.name} onClick={() => onInsert?.(`/${c.name} `)} title={c.description} style={{ cursor: onInsert ? "pointer" : "default" }}>/{c.name}</div>
        ))}
      </Section>
      <Section title={`Subagents (${agents.length})`}>
        {agents.length === 0 ? <Dim>none</Dim> : agents.map((a) => <div key={a.name} title={a.description}><span className="rf-cap-code">AI</span> {a.name}</div>)}
      </Section>
      {live?.plugins?.length ? <Section title={`Plugins (${live.plugins.length})`}>{live.plugins.map((p) => <div key={p.name}>{p.name}</div>)}</Section> : null}
      {live?.model ? <Section title="Model"><div className="data" style={{ fontFamily: "var(--font-data)" }}>{live.model}</div></Section> : null}
    </aside>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rf-cap-section" style={{ minWidth: 0 }}>
      <p className="data" style={{ margin: "0 0 4px", textTransform: "uppercase", letterSpacing: "0.06em" }}>{title}</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, overflow: "hidden" }}>{children}</div>
    </section>
  );
}
function Dim({ children }: { children: React.ReactNode }) { return <span className="data">{children}</span>; }
