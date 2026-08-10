"use client";
import { useEffect, useMemo, useState } from "react";

type Cat = {
  category: string; model: string; pinned: boolean; internal: boolean;
  goal?: string; note?: string; name?: string; priceIn?: number; priceOut?: number;
};
type Model = { slug: string; name: string; index: number | null; agentic: number | null; priceIn: number; priceOut: number };

// Per-category control: either you choose the model (pinned) or the Golden bench
// chooses it every 8h (auto). Both write to config/routing.yaml — same file the
// grader edits, so there's one source of truth rather than a parallel setting.
export default function RoutingSettings() {
  const [cats, setCats] = useState<Cat[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => fetch("/api/routing").then((r) => r.json()).then((d) => setCats(d.categories ?? [])).catch(() => {});
  useEffect(() => {
    load();
    fetch("/api/models").then((r) => r.json()).then((d) => setModels(d.models ?? [])).catch(() => {});
  }, []);

  async function save(category: string, body: Record<string, unknown>) {
    setBusy(true);
    try {
      await fetch("/api/routing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category, ...body }) });
      setOpenFor(null); setQ(""); await load();
    } finally { setBusy(false); }
  }

  const query = q.trim().toLowerCase();
  const shown = useMemo(() => (
    query ? models.filter((m) => m.slug.toLowerCase().includes(query) || m.name.toLowerCase().includes(query)).slice(0, 40) : models.slice(0, 12)
  ), [models, query]);

  return (
    <section>
      <h3 style={{ fontSize: 15, marginBottom: 4 }}>Routing</h3>
      <p className="data" style={{ margin: "0 0 10px" }}>
        Pick a model per category, or leave it on <b>auto</b> and the Golden bench chooses every 8 hours.
        Auto (router) sessions classify your message into one of these.
      </p>

      <div className="panel" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
        {cats.length === 0 && <span className="data">loading…</span>}
        {cats.filter((c) => !c.internal).map((c) => (
          <div key={c.category} style={{ display: "flex", flexDirection: "column", gap: 4, borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <b style={{ fontSize: 13, minWidth: 74 }}>{c.category}</b>

              <button onClick={() => { setOpenFor(openFor === c.category ? null : c.category); setQ(""); }}
                style={{ ...input, flex: 1, minWidth: 200, cursor: "pointer", textAlign: "left", fontFamily: "var(--font-data)", fontSize: 12 }}>
                {c.model} ▾
              </button>

              <label className="data" title="Pinned: your choice, never auto-changed. Auto: the bench picks."
                style={{ display: "flex", alignItems: "center", gap: 5, cursor: "pointer", whiteSpace: "nowrap" }}>
                <input type="checkbox" checked={c.pinned} disabled={busy}
                  onChange={(e) => save(c.category, { pin: e.target.checked })}
                  style={{ margin: 0, accentColor: "var(--core)" }} />
                {c.pinned ? "pinned" : `auto${c.goal ? ` (${c.goal})` : ""}`}
              </label>
            </div>

            {c.note && <span className="data" style={{ fontSize: 11, overflowWrap: "anywhere" }}>{c.note}</span>}

            {openFor === c.category && (
              <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 4 }}>
                <input autoFocus value={q} onChange={(e) => setQ(e.target.value)}
                  placeholder={`Search ${models.length} models…`} style={{ ...input, fontSize: 12 }} />
                <div style={{ maxHeight: 220, overflowY: "auto", display: "flex", flexDirection: "column", gap: 1 }}>
                  {shown.map((m) => (
                    <button key={m.slug} disabled={busy} onClick={() => save(c.category, { model: m.slug })}
                      style={{ ...input, border: "1px solid transparent", cursor: "pointer", textAlign: "left", display: "flex", gap: 8, alignItems: "baseline" }}>
                      <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12 }}>
                        {m.name}
                        <span className="data" style={{ fontSize: 10, display: "block" }}>{m.slug}</span>
                      </span>
                      <span className="data" style={{ fontSize: 10, whiteSpace: "nowrap" }}>
                        {(m.agentic ?? m.index) != null ? `${(m.agentic ?? m.index)!.toFixed(0)} · ` : ""}${m.priceIn.toFixed(2)}/${m.priceOut.toFixed(2)}
                      </span>
                    </button>
                  ))}
                  {shown.length === 0 && <span className="data" style={{ padding: 6 }}>nothing matches “{q}”</span>}
                </div>
                <span className="data" style={{ fontSize: 10 }}>choosing a model pins it, so the bench won&apos;t overwrite you</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

const input = {
  background: "var(--bg-raise)", color: "var(--text)", border: "1px solid var(--line)",
  borderRadius: 8, padding: "5px 10px", font: "inherit", fontSize: 13,
} as const;
