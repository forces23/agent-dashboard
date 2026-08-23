"use client";
import { useEffect, useState } from "react";

type Row = {
  category: string; model: string; pinned: boolean; alive: boolean; tools: boolean;
  index: number | null; priceIn: number; priceOut: number; calls: number; spend: number;
  goal?: string; why?: string; usedFor?: string[];
};
type Change = { ts: string; category: string; from: string; to: string; indexDelta: number | null; priceDelta: number };
type Report = {
  rows: Row[]; applied: Change[]; changes: Change[];
  gradedAt: string; fetched: boolean; graded: number; ranked: number; hasKey: boolean; pricedAt: string;
};

const money = (n: number) => `$${n < 1 ? n.toFixed(4) : n.toFixed(2)}`;

export default function Bench() {
  const [r, setR] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);

  function load(force = false) {
    setBusy(true);
    fetch(`/api/bench${force ? "?force=1" : ""}`)
      .then((x) => x.json()).then(setR).catch(() => {}).finally(() => setBusy(false));
  }
  useEffect(() => load(false), []);

  return (
    <div className="rf-surface rf-bench" style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 1100, minWidth: 0 }}>
      <div className="rf-page-header" style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <div style={{ flex: 1 }}>
          <p className="rf-kicker">Routing matrix // model intelligence</p>
          <h2 className="rf-page-title">Golden bench</h2>
          <p className="data" style={{ margin: "4px 0 0" }}>
            {r
              ? `${r.graded} models scored · ${r.ranked} ranked by real usage · all from OpenRouter · refreshes every 8h (00:00 / 08:00 / 16:00)${r.gradedAt ? ` · last ${new Date(r.gradedAt).toLocaleString()}` : ""}`
              : "loading…"}
          </p>
        </div>
        <button onClick={() => load(true)} disabled={busy} className="rf-button"
          style={{ background: "var(--bg-raise)", border: "1px solid var(--line)", color: "var(--text)", borderRadius: 8, padding: "6px 12px", cursor: busy ? "default" : "pointer" }}>
          {busy ? "refreshing…" : "refresh now"}
        </button>
      </div>

      {r && r.applied.length > 0 && (
        <div className="panel" style={{ padding: "10px 12px", borderColor: "var(--provider)", fontSize: 13 }}>
          <b>Routing updated just now:</b>{" "}
          {r.applied.map((c) => `${c.category}: ${c.from} → ${c.to}`).join(" · ")}
        </div>
      )}

      <div className="panel rf-data-table rf-routing-matrix" style={{ overflowX: "auto", minWidth: 0 }}>
        <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 13 }}>
          <thead>
            <tr className="data">
              {["category", "goal", "model in use", "score", "$/Mtok in→out", "used for", "calls", "why this one"].map((h) => (
                <th key={h} style={{ textAlign: "left", padding: "8px 10px", borderBottom: "1px solid var(--line)", fontWeight: 400 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {r?.rows.map((row) => (
              <tr key={row.category} style={{ borderBottom: "1px solid var(--line)" }}>
                <td style={{ padding: "8px 10px" }}>{row.category}{row.pinned && <span className="data" title="never auto-swapped"> 📌</span>}</td>
                <td style={{ padding: "8px 10px" }} className="data">{row.goal ?? (row.pinned ? "pinned" : "—")}</td>
                <td style={{ padding: "8px 10px", fontFamily: "var(--font-data)", fontSize: 12 }}>{row.model}</td>
                <td style={{ padding: "8px 10px" }}>{row.index?.toFixed(1) ?? <span className="data">—</span>}</td>
                <td style={{ padding: "8px 10px", fontFamily: "var(--font-data)", fontSize: 12 }}>
                  {row.priceIn ? `$${row.priceIn.toFixed(2)}→$${row.priceOut.toFixed(2)}` : <span className="data">local</span>}
                </td>
                <td style={{ padding: "8px 10px", fontSize: 11 }} className="data">{row.usedFor?.slice(0, 2).join(", ") || "—"}</td>
                <td style={{ padding: "8px 10px" }}>{row.calls || <span className="data">0</span>}</td>
                <td style={{ padding: "8px 10px", fontSize: 12 }}>
                  {!row.alive ? <span style={{ color: "var(--agent)" }}>gone from OpenRouter</span>
                    : !row.tools && !row.model.startsWith("ollama/") ? <span style={{ color: "var(--agent)" }}>no tool support</span>
                    : row.why ? <span className="data">{row.why}</span>
                    : <span className="data">{row.pinned ? "pinned by hand" : "—"}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div>
        <p className="data" style={{ textTransform: "uppercase", letterSpacing: "0.06em", margin: "0 0 6px" }}>
          automatic routing changes
        </p>
        {r?.changes.length ? (
          <div className="panel" style={{ padding: "10px 12px", display: "flex", flexDirection: "column", gap: 4 }}>
            {r.changes.map((c, i) => (
              <span key={i} className="data" style={{ fontFamily: "var(--font-data)", overflowWrap: "anywhere" }}>
                {new Date(c.ts).toLocaleString()} · {c.category}: {c.from} → {c.to}
                {c.indexDelta != null ? ` (index ${c.indexDelta > 0 ? "+" : ""}${c.indexDelta}` : " ("}
                {c.priceDelta ? `, ${c.priceDelta > 0 ? "+" : ""}$${c.priceDelta.toFixed(2)}/Mtok)` : ")"}
              </span>
            ))}
          </div>
        ) : (
          <p className="data" style={{ margin: 0 }}>
            None yet. Swaps happen automatically when a tool-capable model scores clearly higher at the same or
            lower price; pinned categories are never touched.
          </p>
        )}
      </div>
    </div>
  );
}
