"use client";

import { useEffect, useRef, useState } from "react";
import { SYSTEM_LINKS, SYSTEM_NODES, type SystemNode, type SystemNodeKind } from "@/lib/system-map";

type View = { x: number; y: number; scale: number };
type Drag = { active: boolean; moved: number; x: number; y: number; viewX: number; viewY: number };
type NodeTelemetry = { metric: string; state: "online" | "optional" | "offline" | "checking" };

const WORLD = { width: 1410, height: 570 };
const NODE_COLORS: Record<SystemNodeKind, string> = {
  interface: "#8FA3BF",
  runtime: "#37E7FF",
  provider: "#9B6CFF",
  memory: "#FF4FD8",
  capability: "#41F0B4",
  observability: "#FF8A4C",
};

function rgba(hex: string, alpha: number) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function radius(node: SystemNode) {
  if (node.kind === "runtime") return 23;
  if (node.kind === "interface" || node.kind === "memory") return 19;
  return 15;
}

function baselineTelemetry(node: SystemNode): NodeTelemetry {
  return { metric: node.optional ? "optional path" : "ready", state: node.optional ? "optional" : "online" };
}

export default function BrainGraph() {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useRef({ width: 1000, height: 650 });
  const view = useRef<View>({ x: 0, y: 0, scale: 1 });
  const drag = useRef<Drag>({ active: false, moved: 0, x: 0, y: 0, viewX: 0, viewY: 0 });
  const selectedRef = useRef<string | null>(null);
  const telemetryRef = useRef<Record<string, NodeTelemetry>>({});
  const initialized = useRef(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<Record<string, NodeTelemetry>>(() => Object.fromEntries(SYSTEM_NODES.map((node) => [node.id, baselineTelemetry(node)])));

  selectedRef.current = selected;
  telemetryRef.current = telemetry;

  const updateTelemetry = (id: string, next: NodeTelemetry) => setTelemetry((current) => ({ ...current, [id]: next }));

  useEffect(() => {
    const controller = new AbortController();
    const json = (url: string) => fetch(url, { signal: controller.signal }).then((response) => response.json());

    json("/api/brain").then((data) => updateTelemetry("memory-vault", { metric: `${data.cards?.length ?? 0} notes indexed`, state: "online" })).catch(() => {});
    json("/api/models").then((data) => updateTelemetry("openrouter", { metric: `${data.models?.length ?? 0} tool-capable models`, state: (data.models?.length ?? 0) > 0 ? "online" : "offline" })).catch(() => {});
    json("/api/models/local").then((data) => updateTelemetry("ollama", { metric: `${data.models?.length ?? 0} local models`, state: (data.models?.length ?? 0) > 0 ? "online" : "optional" })).catch(() => {});
    json("/api/commands").then((data) => updateTelemetry("skills", { metric: `${data.commands?.length ?? 0} registered`, state: "online" })).catch(() => {});
    json("/api/agents").then((data) => updateTelemetry("subagents", { metric: `${data.agents?.length ?? 0} registered`, state: "online" })).catch(() => {});
    json("/api/grounding").then((data) => updateTelemetry("grounding", { metric: data.configured ? `${data.provider} · ${data.usedToday ?? 0}/${data.dailyLimit ?? 100} today` : "search not configured", state: data.configured ? "online" : "optional" })).catch(() => {});
    json("/api/mcp").then((data) => {
      const servers = data.servers ?? [];
      const connected = servers.filter((server: { connected?: boolean }) => server.connected).length;
      updateTelemetry("mcp", { metric: `${connected}/${servers.length} connected`, state: connected > 0 ? "online" : servers.length ? "offline" : "optional" });
    }).catch(() => {});

    return () => controller.abort();
  }, []);

  const fit = () => {
    const { width, height } = size.current;
    const scale = Math.max(0.35, Math.min(1.35, Math.min((width - 70) / WORLD.width, (height - 70) / WORLD.height)));
    view.current = {
      scale,
      x: (width - WORLD.width * scale) / 2,
      y: (height - WORLD.height * scale) / 2,
    };
  };

  useEffect(() => {
    const cv = canvas.current;
    const container = wrap.current;
    if (!cv || !container) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      cv.width = width * dpr;
      cv.height = height * dpr;
      cv.style.width = `${width}px`;
      cv.style.height = `${height}px`;
      size.current = { width, height };
      if (!initialized.current) { fit(); initialized.current = true; }
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduceMotion = motion.matches;
    const onMotion = (event: MediaQueryListEvent) => { reduceMotion = event.matches; };
    motion.addEventListener("change", onMotion);
    let frame = 0;

    const drawNode = (node: SystemNode, isSelected: boolean, isLinked: boolean, dim: boolean, time: number) => {
      const color = NODE_COLORS[node.kind];
      const r = radius(node);
      const pulse = reduceMotion ? 1 : 1 + Math.sin(time * 0.002 + node.x) * 0.035;
      ctx.save();
      ctx.translate(node.x, node.y);
      ctx.globalAlpha = dim ? 0.2 : 1;
      ctx.beginPath();
      ctx.arc(0, 0, (r + 10) * pulse, 0, Math.PI * 2);
      ctx.fillStyle = rgba(color, isSelected ? 0.2 : 0.08);
      ctx.fill();
      ctx.beginPath();
      const s = r * pulse;
      if (node.kind === "runtime") {
        for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + i * Math.PI / 3; const x = Math.cos(a) * s, y = Math.sin(a) * s; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.closePath();
      } else if (node.kind === "memory") {
        ctx.moveTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(0, s); ctx.lineTo(-s, 0); ctx.closePath();
      } else if (node.kind === "capability") {
        ctx.rect(-s * 0.82, -s * 0.82, s * 1.64, s * 1.64);
      } else if (node.kind === "observability") {
        ctx.moveTo(0, -s); ctx.lineTo(s, s); ctx.lineTo(-s, s); ctx.closePath();
      } else {
        ctx.arc(0, 0, s, 0, Math.PI * 2);
      }
      ctx.fillStyle = rgba(color, telemetryRef.current[node.id]?.state === "offline" ? 0.28 : 0.9);
      ctx.fill();
      if (isSelected || isLinked) {
        ctx.beginPath(); ctx.arc(0, 0, r + (isSelected ? 11 : 7), 0, Math.PI * 2);
        ctx.strokeStyle = rgba(color, isSelected ? 0.9 : 0.4); ctx.lineWidth = isSelected ? 2 : 1; ctx.stroke();
      }
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(238,244,255,.94)";
      const fixed = 1 / view.current.scale;
      ctx.font = `600 ${(isSelected ? 14 : 12) * fixed}px var(--font-display), sans-serif`;
      ctx.fillText(node.label, 0, r + 20 * fixed);
      ctx.fillStyle = rgba(color, 0.9);
      ctx.font = `500 ${9 * fixed}px var(--font-data), monospace`;
      ctx.fillText(telemetryRef.current[node.id]?.metric ?? "ready", 0, r + 34 * fixed);
      ctx.restore();
    };

    const draw = (time: number) => {
      const { width, height } = size.current;
      const dpr = window.devicePixelRatio || 1;
      const active = selectedRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(view.current.x, view.current.y);
      ctx.scale(view.current.scale, view.current.scale);

      ctx.strokeStyle = "rgba(55,231,255,.045)";
      ctx.lineWidth = 1 / view.current.scale;
      for (let x = 0; x <= WORLD.width; x += 70) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD.height); ctx.stroke(); }
      for (let y = 0; y <= WORLD.height; y += 70) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD.width, y); ctx.stroke(); }

      for (const link of SYSTEM_LINKS) {
        const from = SYSTEM_NODES.find((node) => node.id === link.from)!;
        const to = SYSTEM_NODES.find((node) => node.id === link.to)!;
        const highlighted = active && (from.id === active || to.id === active);
        const dim = active && !highlighted;
        const color = highlighted ? NODE_COLORS[SYSTEM_NODES.find((node) => node.id === active)!.kind] : "#6D819F";
        ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y);
        ctx.strokeStyle = rgba(color, dim ? 0.045 : highlighted ? 0.75 : link.secondary ? 0.16 : 0.25);
        ctx.lineWidth = (highlighted ? 2 : 1) / view.current.scale;
        if (link.secondary) ctx.setLineDash([7 / view.current.scale, 7 / view.current.scale]);
        ctx.stroke(); ctx.setLineDash([]);
        if (!reduceMotion && !dim) {
          const t = (time * 0.00008 + SYSTEM_LINKS.indexOf(link) * 0.073) % 1;
          ctx.beginPath(); ctx.arc(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, highlighted ? 3.2 : 2.1, 0, Math.PI * 2);
          ctx.fillStyle = rgba(color, highlighted ? 0.95 : 0.55); ctx.fill();
        }
      }

      const connected = new Set<string>();
      if (active) for (const link of SYSTEM_LINKS) { if (link.from === active) connected.add(link.to); if (link.to === active) connected.add(link.from); }
      for (const node of SYSTEM_NODES) drawNode(node, node.id === active, connected.has(node.id), !!active && node.id !== active && !connected.has(node.id), time);
      ctx.restore();
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); motion.removeEventListener("change", onMotion); };
  }, []);

  const screenToWorld = (clientX: number, clientY: number) => {
    const rect = canvas.current!.getBoundingClientRect();
    return { x: (clientX - rect.left - view.current.x) / view.current.scale, y: (clientY - rect.top - view.current.y) / view.current.scale };
  };
  const hit = (clientX: number, clientY: number) => {
    const point = screenToWorld(clientX, clientY);
    return SYSTEM_NODES.find((node) => Math.hypot(node.x - point.x, node.y - point.y) <= radius(node) + 18 / view.current.scale) ?? null;
  };
  const zoomAt = (factor: number, x = size.current.width / 2, y = size.current.height / 2) => {
    const current = view.current;
    const next = Math.max(0.35, Math.min(3.2, current.scale * factor));
    const worldX = (x - current.x) / current.scale;
    const worldY = (y - current.y) / current.scale;
    view.current = { scale: next, x: x - worldX * next, y: y - worldY * next };
  };
  const selectNode = (id: string | null) => setSelected(id);
  const current = SYSTEM_NODES.find((node) => node.id === selected) ?? null;
  const connections = current ? SYSTEM_LINKS.filter((link) => link.from === current.id || link.to === current.id) : [];

  return (
    <div ref={wrap} className="rf-system-map">
      <canvas
        ref={canvas}
        role="application"
        tabIndex={0}
        aria-label="Interactive Agent OS system topology. Drag to pan, scroll to zoom, use arrow keys to select nodes, Enter to open a linked view, and Escape to clear selection."
        onPointerDown={(event) => {
          drag.current = { active: true, moved: 0, x: event.clientX, y: event.clientY, viewX: view.current.x, viewY: view.current.y };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!drag.current.active) { event.currentTarget.style.cursor = hit(event.clientX, event.clientY) ? "pointer" : "grab"; return; }
          const dx = event.clientX - drag.current.x, dy = event.clientY - drag.current.y;
          drag.current.moved = Math.abs(dx) + Math.abs(dy);
          view.current = { ...view.current, x: drag.current.viewX + dx, y: drag.current.viewY + dy };
          event.currentTarget.style.cursor = "grabbing";
        }}
        onPointerUp={(event) => {
          const wasClick = drag.current.moved < 6;
          drag.current.active = false;
          event.currentTarget.style.cursor = "grab";
          if (wasClick) selectNode(hit(event.clientX, event.clientY)?.id ?? null);
        }}
        onDoubleClick={(event) => { const node = hit(event.clientX, event.clientY); if (node?.href) window.location.href = node.href; }}
        onWheel={(event) => {
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          zoomAt(event.deltaY < 0 ? 1.12 : 1 / 1.12, event.clientX - rect.left, event.clientY - rect.top);
        }}
        onKeyDown={(event) => {
          const index = selected ? SYSTEM_NODES.findIndex((node) => node.id === selected) : -1;
          if (event.key === "ArrowRight" || event.key === "ArrowDown") { event.preventDefault(); selectNode(SYSTEM_NODES[(index + 1) % SYSTEM_NODES.length].id); }
          if (event.key === "ArrowLeft" || event.key === "ArrowUp") { event.preventDefault(); selectNode(SYSTEM_NODES[(index - 1 + SYSTEM_NODES.length) % SYSTEM_NODES.length].id); }
          if (event.key === "Escape") selectNode(null);
          if (event.key === "Enter" && current?.href) window.location.href = current.href;
        }}
      />

      <div className="rf-system-map__controls" aria-label="Map controls">
        <button type="button" onClick={() => zoomAt(1.2)} title="Zoom in">＋</button>
        <button type="button" onClick={() => zoomAt(1 / 1.2)} title="Zoom out">－</button>
        <button type="button" onClick={() => { fit(); selectNode(null); }} title="Reset and fit map">⌖ RESET</button>
      </div>

      <div className="rf-system-map__telemetry" aria-live="polite">
        <span>{SYSTEM_NODES.length} SYSTEMS</span>
        <span>{SYSTEM_LINKS.length} FLOWS</span>
        <span>{Object.values(telemetry).filter((item) => item.state === "online").length} ONLINE</span>
      </div>

      {current && (
        <aside className="panel rf-system-map__detail">
          <div className="rf-system-map__detail-head">
            <div><span>{current.kind.toUpperCase()} // {current.id.toUpperCase()}</span><h3>{current.label}</h3></div>
            <button type="button" onClick={() => selectNode(null)} aria-label="Close node details">×</button>
          </div>
          <div className={`rf-system-map__state is-${telemetry[current.id]?.state ?? "online"}`}>{telemetry[current.id]?.metric ?? "ready"}</div>
          <strong>{current.summary}</strong>
          <p>{current.detail}</p>
          {current.href && <button type="button" className="rf-button rf-button--primary" onClick={() => { window.location.href = current.href!; }}>OPEN VIEW ↗</button>}
          <div className="rf-system-map__connections">
            <span>CONNECTED FLOWS</span>
            {connections.map((link) => {
              const otherId = link.from === current.id ? link.to : link.from;
              const other = SYSTEM_NODES.find((node) => node.id === otherId)!;
              return <button type="button" key={`${link.from}-${link.to}`} onClick={() => selectNode(otherId)}><b>{link.from === current.id ? "OUT" : "IN"}</b><span>{link.label}</span><em>{other.label}</em></button>;
            })}
          </div>
        </aside>
      )}

      <div className="rf-system-map__legend" aria-label="System type legend">
        {(Object.entries(NODE_COLORS) as [SystemNodeKind, string][]).map(([kind, color]) => <span key={kind}><i style={{ color }} />{kind}</span>)}
      </div>
    </div>
  );
}