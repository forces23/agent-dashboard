"use client";
import { useEffect, useState } from "react";

type Item = {
  file: string; url: string; kind: "image" | "video"; bytes: number; at: string;
  prompt?: string; model?: string; cost?: number; editedFrom?: string[];
};

const money = (n: number) => `$${n < 1 ? n.toFixed(3) : n.toFixed(2)}`;
const mb = (b: number) => `${(b / 1_048_576).toFixed(1)} MB`;

// Everything generated, across every session. Chat can't do this — an image only
// exists in the conversation that made it, and that conversation scrolls away.
export default function Gallery() {
  const [items, setItems] = useState<Item[]>([]);
  const [totalCost, setTotalCost] = useState(0);
  const [loaded, setLoaded] = useState(false);
  // Index rather than the item itself — the lightbox needs to walk the list.
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const open = openIdx == null ? null : items[openIdx] ?? null;

  function load() {
    fetch("/api/media")
      .then((r) => r.json())
      .then((d) => { setItems(d.items ?? []); setTotalCost(d.totalCost ?? 0); })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }
  useEffect(load, []);

  // Wraps at both ends — a gallery that dead-ends on the last image feels broken.
  function go(delta: number) {
    setOpenIdx((i) => (i == null || items.length === 0 ? i : (i + delta + items.length) % items.length));
  }

  // Arrow keys and Escape, only while the lightbox is open.
  useEffect(() => {
    if (openIdx == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "Escape") setOpenIdx(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openIdx, items.length]);

  async function remove(file: string) {
    if (!confirm(`Delete ${file}? This can't be undone.`)) return;
    await fetch(`/api/media?file=${encodeURIComponent(file)}`, { method: "DELETE" });
    const rest = items.filter((i) => i.file !== file);
    setItems(rest);
    setTotalCost(rest.reduce((s, i) => s + (i.cost ?? 0), 0));
    // Stay put and show whatever slid into this slot; close only if that was the last one.
    setOpenIdx((i) => (rest.length === 0 || i == null ? null : Math.min(i, rest.length - 1)));
    load();
  }

  const bytes = items.reduce((s, i) => s + i.bytes, 0);

  return (
    <div className="rf-surface rf-gallery" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="rf-page-header">
        <div className="rf-page-header__copy">
          <p className="rf-kicker">Media archive // generated artifacts</p>
          <h2 className="rf-page-title">Gallery</h2>
          <p className="data" style={{ margin: "4px 0 0" }}>
            {loaded ? `${items.length} generated · ${money(totalCost)} spent · ${mb(bytes)} on disk` : "loading…"}
          </p>
        </div>
        <span className="rf-chip">ARCHIVE / {items.length.toString().padStart(3, "0")}</span>
      </div>

      {loaded && items.length === 0 && (
        <p style={{ color: "var(--text-dim)" }}>
          Nothing yet. Ask for an image in a chat session — &ldquo;generate an image of…&rdquo; — and it lands here.
        </p>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
        {items.map((it, idx) => (
          <div key={it.file} className="panel rf-gallery-card" style={{ overflow: "hidden", display: "flex", flexDirection: "column" }}>
            <div
              onClick={() => setOpenIdx(idx)}
              style={{ cursor: "zoom-in", background: "var(--bg)", aspectRatio: "1", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}
            >
              {it.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.url} alt={it.prompt ?? it.file} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <video src={it.url} muted playsInline style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              )}
            </div>
            <div style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
              <span style={{ fontSize: 12, lineHeight: 1.35, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
                title={it.prompt ?? it.file}>
                {it.prompt ?? it.file}
              </span>
              <span className="data" style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                <span>{new Date(it.at).toLocaleDateString()}{it.editedFrom ? " · edit" : ""}</span>
                <span>{it.cost != null ? money(it.cost) : ""}</span>
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Lightbox */}
      {open && (
        <div className="rf-lightbox"
          onClick={() => setOpenIdx(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.82)", zIndex: 50, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 24 }}
        >
          {/* stopPropagation everywhere in here, or the backdrop's onClick closes it */}
          {items.length > 1 && (
            <button onClick={(e) => { e.stopPropagation(); go(-1); }} style={{ ...arrow, left: 16 }} aria-label="Previous" title="Previous (←)">‹</button>
          )}

          {open.kind === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={open.url} alt={open.prompt ?? open.file} onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: "80vw", maxHeight: "72vh", objectFit: "contain", borderRadius: 10 }} />
          ) : (
            <video src={open.url} controls autoPlay onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: "80vw", maxHeight: "72vh", borderRadius: 10 }} />
          )}

          {items.length > 1 && (
            <button onClick={(e) => { e.stopPropagation(); go(1); }} style={{ ...arrow, right: 16 }} aria-label="Next" title="Next (→)">›</button>
          )}
          <div onClick={(e) => e.stopPropagation()} className="panel" style={{ padding: 12, maxWidth: 720, width: "100%", display: "flex", flexDirection: "column", gap: 6 }}>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>{open.prompt ?? open.file}</p>
            <p className="data" style={{ margin: 0 }}>
              {[open.model, open.cost != null ? money(open.cost) : null, mb(open.bytes), new Date(open.at).toLocaleString()]
                .filter(Boolean).join(" · ")}
            </p>
            <div style={{ display: "flex", gap: 8, marginTop: 2 }}>
              <a href={open.url} download style={{ ...btn, color: "var(--text)" }}>download</a>
              <button onClick={() => navigator.clipboard?.writeText(open.url)} style={btn} title="Paste this into chat to edit it">
                copy path
              </button>
              <button onClick={() => remove(open.file)} style={{ ...btn, color: "var(--agent)", borderColor: "var(--agent)" }}>delete</button>
              <span className="data" style={{ marginLeft: "auto", alignSelf: "center" }}>{(openIdx ?? 0) + 1} / {items.length}</span>
              <button onClick={() => setOpenIdx(null)} style={btn}>close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const btn = {
  background: "var(--bg-raise)", color: "var(--text-dim)", border: "1px solid var(--line)",
  borderRadius: 8, padding: "5px 12px", fontSize: 12, cursor: "pointer", textDecoration: "none",
} as const;

// Big edge targets, vertically centred — comfortable to hit without aiming.
const arrow = {
  position: "absolute", top: "50%", transform: "translateY(-50%)",
  background: "rgba(18, 24, 38, 0.85)", color: "var(--text)", border: "1px solid var(--line)",
  borderRadius: "50%", width: 48, height: 48, fontSize: 28, lineHeight: 1,
  display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", zIndex: 51,
} as const;
