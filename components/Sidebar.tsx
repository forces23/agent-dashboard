"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSessions } from "./SessionsProvider";
import { targetLabel } from "./SessionView";

// Static nav; the Chat section below is the live session list.
const NAV = [
  // Gallery sits in Console rather than its own "Tools" section — generation
  // happens in chat, so this is a place to look at output, not a tool to run.
  { title: "Console", items: [{ href: "/", label: "Brain map", code: "01" }, { href: "/fitness", label: "Fitness", code: "02" }, { href: "/brain", label: "Memory", code: "03" }, { href: "/gallery", label: "Gallery", code: "04" }, { href: "/metrics", label: "Metrics", code: "05" }, { href: "/bench", label: "Golden bench", code: "06" }] },
];

export default function Sidebar() {
  const { sessions, activeId, addSession, removeSession, setActiveId, loaded, syncError } = useSessions();
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<{ sessionId: string; snippet: string }[]>([]);

  useEffect(() => {
    if (query.trim().length < 2) { setMatches([]); return; }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/sessions?query=${encodeURIComponent(query.trim())}`, { signal: controller.signal })
        .then((res) => res.ok ? res.json() : Promise.reject(new Error("Search failed")))
        .then((data) => setMatches(data.results ?? [])).catch((error) => { if (error.name !== "AbortError") setMatches([]); });
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);

  function open(id: string) { setActiveId(id); router.push("/workspace"); }
  function create() { addSession(); router.push("/workspace"); }
  async function logout() {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (data.authEnabled) window.location.assign("/login");
  }
  async function importArchive(file: File) {
    const text = await file.text();
    const res = await fetch("/api/sessions/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: text });
    if (!res.ok) { const data = await res.json().catch(() => ({})); window.alert(data.error || "Import failed"); return; }
    window.location.reload();
  }
  const displayedSessions = query.trim().length >= 2
    ? matches.flatMap((match) => { const session = sessions.find((candidate) => candidate.id === match.sessionId); return session ? [session] : []; }).filter((session, index, all) => all.findIndex((candidate) => candidate.id === session.id) === index)
    : sessions;

  return (
    <nav className="rf-sidebar" aria-label="Agent OS navigation">
      <div className="rf-brand">
        <div className="rf-brand__mark" aria-hidden="true"><span /><span /><span /></div>
        <div>
          <p className="rf-kicker">Personal AI control plane</p>
          <h1>Agent<span>.OS</span></h1>
          <div className="rf-status rf-status--online">system online</div>
        </div>
      </div>

      {NAV.map((s) => (
        <div key={s.title}>
          <p className="rf-nav-label">{s.title}</p>
          {s.items.map((i) => (
            <Link key={i.href} href={i.href} className={`rf-nav-link ${pathname === i.href ? "is-active" : ""}`}>
              <span className="rf-nav-link__code">{i.code}</span><span>{i.label}</span>
            </Link>
          ))}
        </div>
      ))}

      {/* Chat sessions — fill the remaining height and scroll */}
      <div className="rf-session-rack">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <p className="rf-nav-label" style={{ margin: 0 }}>Channels</p>
          <button onClick={create} className="rf-button rf-sidebar-new" title="New session">
            + New
          </button>
        </div>
        <div style={{ display: "flex", gap: 5 }}>
          <input value={query} onChange={(event) => setQuery(event.target.value)} className="rf-input" type="search" placeholder="Search transcripts" aria-label="Search conversation transcripts" style={{ minWidth: 0, width: "100%", padding: "6px 8px" }} />
          {activeId && <a className="rf-button" href={`/api/sessions/${activeId}/export`} title="Export active conversation" aria-label="Export active conversation">↓</a>}
          <label className="rf-button" title="Import conversation archive" aria-label="Import conversation archive" style={{ cursor: "pointer" }}>↑<input type="file" accept="application/json,.json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void importArchive(file); }} /></label>
        </div>
        <div className="rf-session-list">
          {syncError && <div role="alert" className="data" style={{ color: "var(--danger, #ff6b8a)", padding: "8px" }}>{syncError} Reload to retry; the local backup was retained.</div>}
          {loaded && displayedSessions.map((s) => (
            <div key={s.id} className={`rf-session ${s.id === activeId ? "is-active" : ""}`}>
              <button onClick={() => open(s.id)} className="rf-session__open" aria-current={s.id === activeId ? "page" : undefined}>
                <span className="rf-session__title">{s.title}</span>
                <span className="data rf-session__target">{targetLabel(s.target)}</span>
                {query.trim().length >= 2 && <span className="data" style={{ fontSize: 9, color: "var(--text-dim)" }}>{matches.find((match) => match.sessionId === s.id)?.snippet}</span>}
              </button>
              <button onClick={() => removeSession(s.id)} className="rf-session__close" title="Close session" aria-label={`Close ${s.title}`}>×</button>
            </div>
          ))}
        </div>
      </div>

      <div className="rf-sidebar-footer">
        <Link href="/settings" className={pathname === "/settings" ? "is-active" : ""}>
          <span className="rf-nav-link__code">SYS</span> Settings
        </Link>
        <button onClick={() => void logout()} className="data" title="Lock Agent OS">LOCK</button>
      </div>
    </nav>
  );
}
