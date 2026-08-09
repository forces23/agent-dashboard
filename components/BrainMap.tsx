"use client";
import { useEffect, useRef, useState } from "react";

// The memory globe: notes distributed on a sphere, [[wikilinks]] as arcs across it.
// Drag to orbit, wheel / +- to zoom, Reset to recenter. Auto-rotates when idle.
// Hand-rolled 3D-on-2D-canvas (no libraries), same spirit as BrainGraph.

type Card = { path: string; title: string; summary: string; tags: string[]; links: string[] };
type Graph = { cards: Card[]; edges: [string, string][]; backlinks: Record<string, string[]> };
type Vec = { x: number; y: number; z: number };

export default function BrainMap() {
  const wrap = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const [graph, setGraph] = useState<Graph | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [body, setBody] = useState<string>("");

  const selRef = useRef<string | null>(null);
  selRef.current = selected;
  const rot = useRef({ x: -0.25, y: 0 });
  const zoom = useRef(1);
  const drag = useRef<{ on: boolean; moved: number; px: number; py: number }>({ on: false, moved: 0, px: 0, py: 0 });
  const size = useRef({ w: 800, h: 600 });
  const proj = useRef<Record<string, { x: number; y: number; z: number }>>({});

  useEffect(() => {
    fetch("/api/brain").then((r) => r.json()).then(setGraph).catch(() => setGraph({ cards: [], edges: [], backlinks: {} }));
  }, []);

  useEffect(() => {
    if (!selected) { setBody(""); return; }
    fetch(`/api/brain?path=${encodeURIComponent(selected)}`).then((r) => r.json()).then((d) => setBody(d.body || "")).catch(() => setBody(""));
  }, [selected]);

  useEffect(() => {
    if (!graph || !graph.cards.length) return;
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;

    // Fibonacci-sphere placement — even spread regardless of count.
    const n = graph.cards.length;
    const golden = Math.PI * (3 - Math.sqrt(5));
    const base: Vec[] = graph.cards.map((_, i) => {
      if (n === 1) return { x: 0, y: 0, z: 1 };
      const y = 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const t = i * golden;
      return { x: Math.cos(t) * r, y, z: Math.sin(t) * r };
    });
    const deg = graph.cards.map(() => 1);
    const idx = new Map(graph.cards.map((c, i) => [c.path, i]));
    for (const [a, b] of graph.edges) { const ia = idx.get(a), ib = idx.get(b); if (ia != null) deg[ia]++; if (ib != null) deg[ib]++; }

    const resize = () => {
      const w = wrap.current!.clientWidth, h = wrap.current!.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      cv.width = w * dpr; cv.height = h * dpr;
      cv.style.width = w + "px"; cv.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      size.current = { w, h };
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap.current!);

    let raf = 0;
    const draw = (time: number) => {
      const sel = selRef.current;
      const { w, h } = size.current;
      const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.36 * zoom.current;
      if (!drag.current.on && !sel) rot.current.y += 0.0016; // idle spin
      const { x: rx, y: ry } = rot.current;
      const cosY = Math.cos(ry), sinY = Math.sin(ry), cosX = Math.cos(rx), sinX = Math.sin(rx);

      ctx.clearRect(0, 0, w, h);

      const P: { i: number; sx: number; sy: number; z: number }[] = [];
      base.forEach((p, i) => {
        const x1 = p.x * cosY + p.z * sinY;
        const z1 = -p.x * sinY + p.z * cosY;
        const y2 = p.y * cosX - z1 * sinX;
        const z2 = p.y * sinX + z1 * cosX;
        const persp = 1 + z2 * 0.32;
        P.push({ i, sx: cx + x1 * R * persp, sy: cy - y2 * R * persp, z: z2 });
      });
      const pos: Record<string, { x: number; y: number; z: number }> = {};
      P.forEach((p) => (pos[graph.cards[p.i].path] = { x: p.sx, y: p.sy, z: p.z }));
      proj.current = pos;

      // edges (behind nodes), depth-faded
      for (const [a, b] of graph.edges) {
        const pa = pos[a], pb = pos[b];
        if (!pa || !pb) continue;
        const active = sel && (a === sel || b === sel);
        const depth = (pa.z + pb.z) / 2;
        const alpha = active ? 0.6 : sel ? 0.04 : 0.06 + (depth + 1) * 0.09;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = active ? "rgba(139,124,246,0.7)" : `rgba(138,147,166,${alpha})`;
        ctx.lineWidth = active ? 1.8 : 0.7;
        ctx.stroke();
      }

      // nodes, far-to-near
      P.sort((a, b) => a.z - b.z).forEach((p) => {
        const c = graph.cards[p.i];
        const isSel = sel === c.path;
        const linked = sel && graph.edges.some(([a, b]) => (a === sel && b === c.path) || (b === sel && a === c.path));
        const dim = sel && !isSel && !linked;
        const front = (p.z + 1) / 2; // 0 back … 1 front
        const r = (3.5 + Math.min(6, deg[p.i] * 0.8)) * (0.55 + front * 0.6) * Math.min(1.6, zoom.current);
        const breathe = 1 + Math.sin(time * 0.002 + p.i) * 0.05;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, (r + 5) * breathe, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(139,124,246,${dim ? 0.03 : 0.05 + front * 0.1})`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r * breathe, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(139,124,246,${dim ? 0.15 : 0.35 + front * 0.6})`;
        ctx.fill();
        if (isSel) {
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, r * breathe + 7, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(139,124,246,0.7)";
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        if (!dim && (front > 0.4 || isSel)) {
          ctx.textAlign = "center";
          ctx.fillStyle = `rgba(230,228,221,${isSel ? 0.95 : 0.35 + front * 0.55})`;
          ctx.font = "500 11px var(--font-body), sans-serif";
          ctx.fillText(c.title.length > 24 ? c.title.slice(0, 23) + "…" : c.title, p.sx, p.sy + r + 13);
        }
      });
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [graph]);

  // pointer: drag to orbit; a near-stationary press is a click (select).
  const onDown = (e: React.PointerEvent) => {
    drag.current = { on: true, moved: 0, px: e.clientX, py: e.clientY };
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current.on) return;
    const dx = e.clientX - drag.current.px, dy = e.clientY - drag.current.py;
    drag.current.moved += Math.abs(dx) + Math.abs(dy);
    rot.current.y += dx * 0.006;
    rot.current.x = Math.max(-1.3, Math.min(1.3, rot.current.x + dy * 0.006));
    drag.current.px = e.clientX; drag.current.py = e.clientY;
  };
  const onUp = (e: React.PointerEvent) => {
    const wasClick = drag.current.moved < 6;
    drag.current.on = false;
    if (!wasClick) return;
    const rect = ref.current!.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    let best: string | null = null, bd = 22 * 22;
    for (const [path, p] of Object.entries(proj.current)) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) { bd = d; best = path; }
    }
    setSelected(best && best === selected ? null : best);
  };
  const onWheel = (e: React.WheelEvent) => { zoom.current = Math.max(0.4, Math.min(4, zoom.current * (1 - e.deltaY * 0.0012))); };
  const nudge = (f: number) => { zoom.current = Math.max(0.4, Math.min(4, zoom.current * f)); };
  const reset = () => { rot.current = { x: -0.25, y: 0 }; zoom.current = 1; setSelected(null); };

  if (graph && !graph.cards.length) {
    return (
      <p style={{ color: "var(--text-dim)", fontSize: 14, padding: 20 }}>
        No notes in the vault yet. Add markdown files under <code>VAULT_PATH</code>, or ask a chat session to <code>remember</code> something.
      </p>
    );
  }

  const selCard = graph?.cards.find((c) => c.path === selected) || null;
  const backs = selected ? graph?.backlinks[selected] || [] : [];
  const btn: React.CSSProperties = {
    background: "var(--bg-raise)", border: "1px solid var(--line)", color: "var(--text-dim)",
    borderRadius: 6, width: 30, height: 30, cursor: "pointer", fontFamily: "var(--font-data)", fontSize: 14,
  };

  return (
    <div ref={wrap} style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
      <canvas
        ref={ref}
        style={{ position: "absolute", inset: 0, cursor: drag.current.on ? "grabbing" : "grab", touchAction: "none" }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onWheel={onWheel}
        role="img" aria-label="Memory globe: notes linked by wikilinks"
      />
      {/* controls */}
      <div style={{ position: "absolute", top: 12, right: 12, display: "flex", gap: 6 }}>
        <button style={btn} title="Zoom in" onClick={() => nudge(1.2)}>＋</button>
        <button style={btn} title="Zoom out" onClick={() => nudge(1 / 1.2)}>－</button>
        <button style={{ ...btn, width: "auto", padding: "0 10px" }} title="Reset view" onClick={reset}>⌖ Reset</button>
      </div>
      {/* detail panel */}
      {selCard && (
        <aside className="panel" style={{ position: "absolute", top: 12, left: 12, width: 320, maxHeight: "calc(100% - 24px)", overflowY: "auto", padding: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
            <h3 style={{ fontSize: 15 }}>{selCard.title}</h3>
            <span onClick={() => setSelected(null)} className="data" style={{ cursor: "pointer" }} title="Close">✕</span>
          </div>
          <p className="data" style={{ margin: "2px 0 8px" }}>{selCard.path}</p>
          {selCard.tags.length > 0 && <p className="data" style={{ margin: "0 0 8px" }}>{selCard.tags.map((t) => `#${t}`).join(" ")}</p>}
          {selCard.summary && <p style={{ fontSize: 13, color: "var(--text-dim)", margin: "0 0 10px" }}>{selCard.summary}</p>}
          {backs.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <p className="data" style={{ textTransform: "uppercase", letterSpacing: "0.08em", margin: "0 0 4px" }}>Backlinks</p>
              {backs.map((b) => (
                <div key={b} onClick={() => setSelected(b)} style={{ fontSize: 12, color: "var(--core)", cursor: "pointer" }}>← {b}</div>
              ))}
            </div>
          )}
          <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, fontFamily: "var(--font-data)", color: "var(--text)", background: "transparent", margin: 0 }}>{body}</pre>
        </aside>
      )}
    </div>
  );
}
