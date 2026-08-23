"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Target } from "./SessionView";
import { targetToValue, valueToTarget, targetLabel } from "./SessionView";

type Ranked = {
  slug: string; name: string;
  index: number | null; coding: number | null;
  priceIn: number; priceOut: number; context: number;
};

const TOP = 10;

// Replaces the hardcoded four-model <select>. Shows the ten best-graded models by
// default and searches all ~330 tool-capable ones — a native <select> can't do that.
// The ranking comes from the Golden bench, so it re-sorts itself as grades update.
export default function ModelPicker({ target, localModels, onPick }: {
  target: Target;
  localModels: string[];
  onPick: (t: Target) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [models, setModels] = useState<Ranked[]>([]);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/models").then((r) => r.json()).then((d) => setModels(d.models ?? [])).catch(() => {});
  }, []);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const query = q.trim().toLowerCase();
  const shown = useMemo(() => {
    if (!query) return models.slice(0, TOP);           // top 10 by grade
    return models.filter((m) => m.slug.toLowerCase().includes(query) || m.name.toLowerCase().includes(query)).slice(0, 60);
  }, [models, query]);

  function choose(t: Target) { onPick(t); setOpen(false); setQ(""); }

  const current = targetToValue(target);

  return (
    <div ref={box} className="rf-model-picker" style={{ position: "relative" }}>
      <button onClick={() => setOpen((v) => !v)} className="rf-button rf-model-picker__trigger" aria-expanded={open}
        style={{ background: "var(--bg-raise)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 8, padding: "6px 10px", font: "inherit", fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 8, minWidth: 220, textAlign: "left" }}>
        <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{targetLabel(target)}</span>
        <span className="data">▾</span>
      </button>

      {open && (
        <div className="panel rf-model-picker__menu" style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, width: 460, maxWidth: "90vw", zIndex: 40, padding: 8, display: "flex", flexDirection: "column", gap: 6, maxHeight: "70vh" }}>
          <input
            autoFocus value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={`Search ${models.length} models…`}
            className="rf-input" style={{ padding: "8px 9px", font: "inherit", fontSize: 13 }}
          />

          <div style={{ overflowY: "auto", display: "flex", flexDirection: "column", gap: 1 }}>
            {!query && (
              <>
                <Head>Router &amp; subscription</Head>
                <Item active={current === "auto"} onClick={() => choose({ kind: "auto" })} label="Auto (router)" hint="picks per task" />
                <Item active={current === "subscription"} onClick={() => choose({ kind: "subscription" })} label="Claude (subscription)" hint="off the meter" />
                {localModels.length > 0 && <Head>Local (Ollama)</Head>}
                {localModels.map((m) => (
                  <Item key={m} active={current === `local:${m}`} onClick={() => choose({ kind: "local", model: m })} label={m} hint="local" />
                ))}
                <Head>Top {TOP} by grade</Head>
              </>
            )}
            {query && <Head>{shown.length} match{shown.length === 1 ? "" : "es"}</Head>}

            {shown.map((m) => (
              <Item
                key={m.slug}
                active={current === `openrouter:${m.slug}`}
                onClick={() => choose({ kind: "openrouter", model: m.slug })}
                label={m.name}
                sub={m.slug}
                hint={`${m.index != null ? `${m.index.toFixed(1)} · ` : ""}$${m.priceIn.toFixed(2)}/$${m.priceOut.toFixed(2)}`}
              />
            ))}
            {shown.length === 0 && <p className="data" style={{ padding: "8px 6px", margin: 0 }}>No model matches “{q}”.</p>}
          </div>

          <p className="data" style={{ margin: 0, paddingTop: 4, borderTop: "1px solid var(--line)" }}>
            ranked by Artificial Analysis grade · tool-capable only · updates every 8h
          </p>
        </div>
      )}
    </div>
  );
}

function Head({ children }: { children: React.ReactNode }) {
  return <p className="data" style={{ margin: "6px 0 2px", padding: "0 6px", textTransform: "uppercase", letterSpacing: "0.06em" }}>{children}</p>;
}

function Item({ label, sub, hint, active, onClick }: {
  label: string; sub?: string; hint?: string; active?: boolean; onClick: () => void;
}) {
  return (
    <button onClick={onClick} className={`rf-model-item ${active ? "is-active" : ""}`}
      style={{ background: active ? "var(--bg)" : "transparent", border: "1px solid", borderColor: active ? "var(--core)" : "transparent", borderRadius: 6, padding: "6px 8px", cursor: "pointer", color: "var(--text)", textAlign: "left", display: "flex", alignItems: "baseline", gap: 8, width: "100%", font: "inherit", fontSize: 13 }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
        {sub && <span className="data" style={{ display: "block", fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub}</span>}
      </span>
      {hint && <span className="data" style={{ whiteSpace: "nowrap", fontSize: 11 }}>{hint}</span>}
    </button>
  );
}
