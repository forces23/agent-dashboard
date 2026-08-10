"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSessions } from "./SessionsProvider";
import { targetLabel } from "./SessionView";

// Static nav; the Chat section below is the live session list.
const NAV = [
  // Gallery sits in Console rather than its own "Tools" section — generation
  // happens in chat, so this is a place to look at output, not a tool to run.
  { title: "Console", items: [{ href: "/", label: "Brain map" }, { href: "/brain", label: "Memory" }, { href: "/gallery", label: "Gallery" }, { href: "/metrics", label: "Metrics" }, { href: "/bench", label: "Golden bench" }] },
];

export default function Sidebar() {
  const { sessions, activeId, addSession, removeSession, setActiveId, loaded } = useSessions();
  const router = useRouter();

  function open(id: string) { setActiveId(id); router.push("/workspace"); }
  function create() { addSession(); router.push("/workspace"); }
  async function logout() {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (data.authEnabled) window.location.assign("/login");
  }

  return (
    <nav style={{ borderRight: "1px solid var(--line)", padding: "20px 16px", display: "flex", flexDirection: "column", gap: 16, height: "100vh" }}>
      <div>
        <h1 style={{ fontSize: 16 }}>Agent OS</h1>
        <p className="data" style={{ margin: "2px 0 0" }}>mission control</p>
      </div>

      {NAV.map((s) => (
        <div key={s.title}>
          <p className="data" style={{ textTransform: "uppercase", letterSpacing: "0.08em", margin: "0 0 6px" }}>{s.title}</p>
          {s.items.map((i) => (
            <Link key={i.href} href={i.href} style={{ display: "block", padding: "6px 8px", borderRadius: 6, fontSize: 14 }}>{i.label}</Link>
          ))}
        </div>
      ))}

      {/* Chat sessions — fill the remaining height and scroll */}
      <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minHeight: 0 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <p className="data" style={{ textTransform: "uppercase", letterSpacing: "0.08em", margin: 0 }}>Chat</p>
          <button onClick={create} className="data" title="New session"
            style={{ background: "none", border: "1px solid var(--line)", color: "var(--text-dim)", borderRadius: 6, padding: "1px 8px", cursor: "pointer" }}>
            + new
          </button>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, overflowY: "auto", flex: 1, minHeight: 0 }}>
          {loaded && sessions.map((s) => (
            <div key={s.id} onClick={() => open(s.id)}
              style={{ padding: "6px 8px", borderRadius: 6, cursor: "pointer", border: "1px solid", background: s.id === activeId ? "var(--bg-raise)" : "transparent", borderColor: s.id === activeId ? "var(--core)" : "transparent" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                <span style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.title}</span>
                <span onClick={(e) => { e.stopPropagation(); removeSession(s.id); }} className="data" style={{ cursor: "pointer" }} title="Close session">✕</span>
              </div>
              <span className="data" style={{ fontSize: 11 }}>{targetLabel(s.target)}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", borderTop: "1px solid var(--line)" }}>
        <Link href="/settings" style={{ display: "flex", alignItems: "center", gap: 6, flex: 1, padding: "8px", fontSize: 13, color: "var(--text-dim)" }}>
          ⚙ Settings
        </Link>
        <button onClick={() => void logout()} className="data" title="Lock Agent OS"
          style={{ background: "none", border: 0, color: "var(--text-dim)", padding: 8, cursor: "pointer" }}>lock</button>
      </div>
    </nav>
  );
}
