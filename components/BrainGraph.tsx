"use client";
import { useEffect, useRef, useState } from "react";

// The signature element of Mission Control: a living map of the Agent OS.
// Nodes = components, links = real data flows, pulses = context moving.
// Click a node to isolate its connections; click again to open it.

type Node = {
  id: string; x: number; y: number; r: number;
  color: string; label: string; sub?: string; href?: string;
};

const COLORS = {
  core: "#8B7CF6",     // memory vault / grading — signal violet
  provider: "#2DD4A7", // models & providers — phosphor teal
  agent: "#F0784A",    // agents — ember
  tool: "#E066A6",     // generation tools — magenta
  infra: "#8A93A6",    // interface & control — slate
};

const NODES: Node[] = [
  { id: "vault",   x: 340, y: 235, r: 17, color: COLORS.core,     label: "Memory vault", sub: "shared brain" },
  { id: "bench",   x: 195, y: 65,  r: 8,  color: COLORS.core,     label: "Golden bench", sub: "grading loop", href: "/bench" },
  { id: "dash",    x: 340, y: 75,  r: 12, color: COLORS.infra,    label: "Dashboard", sub: "you are here" },
  { id: "router",  x: 340, y: 152, r: 10, color: COLORS.infra,    label: "Router" },
  { id: "discord", x: 480, y: 395, r: 10, color: COLORS.infra,    label: "Discord", sub: "approvals" },
  { id: "claude",  x: 125, y: 125, r: 11, color: COLORS.provider, label: "Claude Pro", sub: "+ Claude Code" },
  { id: "openrtr", x: 165, y: 260, r: 13, color: COLORS.provider, label: "OpenRouter", sub: "300+ models" },
  { id: "ollama",  x: 115, y: 375, r: 9,  color: COLORS.provider, label: "Ollama", sub: "local, optional" },
  { id: "hermes",  x: 540, y: 170, r: 12, color: COLORS.agent,    label: "Hermes Agent", sub: "daemon" },
  { id: "n8n",     x: 555, y: 295, r: 11, color: COLORS.agent,    label: "n8n agents", sub: "ops, research" },
  { id: "imgapi",  x: 235, y: 400, r: 9,  color: COLORS.tool,     label: "Image API", href: "/tools" },
  { id: "vidapi",  x: 350, y: 420, r: 9,  color: COLORS.tool,     label: "Video API", href: "/tools" },
];

const LINKS: [string, string][] = [
  ["dash", "router"], ["router", "vault"],
  ["router", "claude"], ["router", "openrtr"], ["router", "ollama"],
  ["vault", "claude"], ["vault", "openrtr"], ["vault", "hermes"],
  ["vault", "n8n"], ["vault", "ollama"],
  ["hermes", "openrtr"], ["n8n", "openrtr"],
  ["dash", "imgapi"], ["dash", "vidapi"],
  ["router", "imgapi"], ["router", "vidapi"],
  ["hermes", "discord"], ["n8n", "discord"], ["vidapi", "discord"],
  ["bench", "vault"], ["bench", "router"],
  ["dash", "claude"], ["dash", "hermes"],
];

const W = 680, H = 470;

function hexA(hex: string, a: number) {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${a})`;
}

export default function BrainGraph() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const selRef = useRef(selected);
  selRef.current = selected;

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.scale(dpr, dpr);

    const byId = Object.fromEntries(NODES.map((n) => [n.id, n]));
    const pulses = LINKS.map((l) => ({ l, t: Math.random(), speed: 0.0015 + Math.random() * 0.002 }));
    let raf = 0;

    const drift = (n: Node, time: number) => ({
      x: n.x + Math.sin(time * 0.0004 + n.id.length) * 3,
      y: n.y + Math.cos(time * 0.0005 + n.id.length * 2) * 3,
    });

    const draw = (time: number) => {
      const sel = selRef.current;
      ctx.clearRect(0, 0, W, H);
      const pos: Record<string, { x: number; y: number }> = {};
      NODES.forEach((n) => (pos[n.id] = drift(n, time)));

      LINKS.forEach(([a, b]) => {
        const pa = pos[a], pb = pos[b];
        const active = sel && (a === sel || b === sel);
        const mx = (pa.x + pb.x) / 2 + (pa.y - pb.y) * 0.12;
        const my = (pa.y + pb.y) / 2 + (pb.x - pa.x) * 0.12;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.quadraticCurveTo(mx, my, pb.x, pb.y);
        ctx.strokeStyle = active ? hexA(byId[sel!].color, 0.6) : hexA("#8A93A6", sel ? 0.06 : 0.2);
        ctx.lineWidth = active ? 1.8 : 0.8;
        ctx.stroke();
      });

      pulses.forEach((p) => {
        p.t += p.speed * (sel ? 0.4 : 1);
        if (p.t > 1) p.t = 0;
        const active = sel && (p.l[0] === sel || p.l[1] === sel);
        if (sel && !active) return;
        const pa = pos[p.l[0]], pb = pos[p.l[1]];
        const mx = (pa.x + pb.x) / 2 + (pa.y - pb.y) * 0.12;
        const my = (pa.y + pb.y) / 2 + (pb.x - pa.x) * 0.12;
        const t = p.t, u = 1 - t;
        const x = u * u * pa.x + 2 * u * t * mx + t * t * pb.x;
        const y = u * u * pa.y + 2 * u * t * my + t * t * pb.y;
        ctx.beginPath();
        ctx.arc(x, y, active ? 3.4 : 2.2, 0, Math.PI * 2);
        ctx.fillStyle = hexA(active ? byId[sel!].color : byId[p.l[0]].color, 0.85);
        ctx.fill();
      });

      NODES.forEach((n) => {
        const p = pos[n.id];
        const isSel = sel === n.id;
        const linked = sel && LINKS.some(([a, b]) => (a === sel && b === n.id) || (b === sel && a === n.id));
        const dim = sel && !isSel && !linked;
        const breathe = 1 + Math.sin(time * 0.002 + n.x) * 0.05;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (n.r + 6) * breathe, 0, Math.PI * 2);
        ctx.fillStyle = hexA(n.color, dim ? 0.04 : 0.13);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x, p.y, n.r * breathe, 0, Math.PI * 2);
        ctx.fillStyle = hexA(n.color, dim ? 0.2 : 0.92);
        ctx.fill();
        if (isSel) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, n.r * breathe + 9, 0, Math.PI * 2);
          ctx.strokeStyle = hexA(n.color, 0.6);
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.textAlign = "center";
        ctx.fillStyle = dim ? "rgba(230,228,221,0.25)" : "rgba(230,228,221,0.92)";
        ctx.font = "500 12px var(--font-body), sans-serif";
        ctx.fillText(n.label, p.x, p.y + n.r + 17);
        if (n.sub) {
          ctx.fillStyle = "rgba(138,147,166,0.8)";
          ctx.font = "400 10.5px var(--font-body), sans-serif";
          ctx.fillText(n.sub, p.x, p.y + n.r + 30);
        }
      });
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const hit = (e: React.MouseEvent) => {
    const rect = ref.current!.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    return NODES.find((n) => Math.hypot(n.x - x, n.y - y) < n.r + 16);
  };

  return (
    <canvas
      ref={ref}
      style={{ width: "100%", maxWidth: "100%", maxHeight: "100%", height: "auto", display: "block", cursor: "pointer" }}
      aria-label="Live map of the Agent OS: memory vault at center, linked to dashboard, router, providers, agents, and tools"
      role="img"
      onClick={(e) => {
        const n = hit(e);
        if (!n) return setSelected(null);
        if (selected === n.id && n.href) window.location.href = n.href;
        else setSelected(selected === n.id ? null : n.id);
      }}
    />
  );
}
