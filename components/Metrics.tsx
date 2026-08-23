"use client";
import { useEffect, useState } from "react";

type Agg = { calls: number; cost: number; prompt: number; completion: number };
type Group = { name: string; calls: number; cost: number; tokens: number };
type Metrics = {
  month: string; limitUsd: number;
  monthly: Agg; allTime: Agg;
  byModel: Group[]; byCategory: Group[]; lastTs: string | null;
  search: { today: number; dailyLimit: number; month: number };
};

const money = (n: number) => `$${n < 1 ? n.toFixed(4) : n.toFixed(2)}`;
const num = (n: number) => n.toLocaleString();

export default function MetricsView() {
  const [m, setM] = useState<Metrics | null>(null);
  useEffect(() => {
    const load = () => fetch("/api/usage").then((r) => r.json()).then((d) => setM(d.metrics)).catch(() => {});
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, []);
  if (!m) return null;

  const pct = m.limitUsd ? Math.min(100, (m.monthly.cost / m.limitUsd) * 100) : 0;
  const monthTokens = m.monthly.prompt + m.monthly.completion;

  return (
    <div className="rf-surface rf-metrics" style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 1000 }}>
      <div className="rf-page-header">
        <div className="rf-page-header__copy">
        <p className="rf-kicker">Telemetry // cost and utilization</p>
        <h2 className="rf-page-title">Metrics</h2>
        <p className="data" style={{ margin: "4px 0 0" }}>Usage from the cost log ({m.month}){m.lastTs ? ` · last call ${new Date(m.lastTs).toLocaleString()}` : ""}.</p>
        </div>
        <span className="rf-status rf-status--online">live / 5s</span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 12 }}>
        <Card label="Spend this month">
          <Big>{money(m.monthly.cost)}<span className="data"> / ${m.limitUsd || "∞"}</span></Big>
          <div style={{ height: 4, background: "var(--line)", borderRadius: 2, marginTop: 6 }}>
            <div style={{ height: 4, width: `${pct}%`, background: pct > 80 ? "var(--agent)" : "var(--provider)", borderRadius: 2 }} />
          </div>
        </Card>
        <Card label="Spend all-time"><Big>{money(m.allTime.cost)}</Big></Card>
        <Card label="Calls this month"><Big>{num(m.monthly.calls)}</Big><span className="data">{num(m.allTime.calls)} all-time</span></Card>
        <Card label="Tokens this month"><Big>{num(monthTokens)}</Big><span className="data">{num(m.monthly.prompt)} in · {num(m.monthly.completion)} out</span></Card>
        {/* Grounding is metered by call count, not dollars — free tiers cap requests. */}
        <Card label="Web lookups today">
          <Big>{num(m.search?.today ?? 0)}<span className="data"> / {m.search?.dailyLimit ?? 0}</span></Big>
          <span className="data">{num(m.search?.month ?? 0)} this month</span>
        </Card>
      </div>

      <Table title="By model (this month)" rows={m.byModel} />
      <Table title="By category (this month)" rows={m.byCategory} />
    </div>
  );
}

function Card({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="panel rf-telemetry-card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 2 }}>
      <p className="data" style={{ margin: 0, textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</p>
      {children}
    </div>
  );
}
function Big({ children }: { children: React.ReactNode }) {
  return <p style={{ fontFamily: "var(--font-data)", fontSize: 22, margin: "2px 0 0" }}>{children}</p>;
}

function Table({ title, rows }: { title: string; rows: Group[] }) {
  return (
    <div>
      <h3 style={{ fontSize: 15, marginBottom: 8 }}>{title}</h3>
      <div className="panel rf-data-table" style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr", padding: "8px 12px", borderBottom: "1px solid var(--line)" }} className="data">
          <span>name</span><span style={{ textAlign: "right" }}>calls</span><span style={{ textAlign: "right" }}>tokens</span><span style={{ textAlign: "right" }}>cost</span>
        </div>
        {rows.length === 0 && <div style={{ padding: "10px 12px" }} className="data">no calls yet</div>}
        {rows.map((r) => (
          <div key={r.name} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr", padding: "8px 12px", fontSize: 13, borderTop: "1px solid var(--line)" }}>
            <span style={{ fontFamily: "var(--font-data)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</span>
            <span style={{ textAlign: "right" }}>{num(r.calls)}</span>
            <span style={{ textAlign: "right" }}>{num(r.tokens)}</span>
            <span style={{ textAlign: "right" }}>{money(r.cost)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
