"use client";

import { FormEvent, useEffect, useState } from "react";
import { safeRedirectPath } from "@/lib/security";

export default function LoginPage() {
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState(false);

  useEffect(() => {
    setSetup(new URLSearchParams(window.location.search).get("setup") === "1");
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!token || busy) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error ?? "Login failed."); return; }
      const next = new URLSearchParams(window.location.search).get("next");
      window.location.assign(safeRedirectPath(next));
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rf-login" style={{ position: "fixed", inset: 0, zIndex: 1000, display: "grid", placeItems: "center", padding: 24 }}>
      <form onSubmit={submit} className="panel rf-login-terminal" style={{ width: "min(450px, 100%)", padding: 0, display: "flex", flexDirection: "column" }}>
        <div className="rf-terminal-bar">AGENT.OS // SECURE ACCESS</div>
        <div className="rf-login-terminal__body">
        <div className="rf-login-identity">
          <div className="rf-brand__mark" aria-hidden="true"><span /><span /><span /></div>
          <div><p className="rf-kicker">Personal AI control plane</p><h1>IDENTITY GATE</h1><span className="rf-status rf-status--online">secure channel</span></div>
        </div>
        {setup ? (
          <div style={{ border: "1px solid var(--agent)", borderRadius: 8, padding: 10, color: "var(--agent)", fontSize: 13 }}>
            Production is locked. Set <code>AGENT_OS_ACCESS_TOKEN</code> on the server, then restart it.
          </div>
        ) : (
          <>
            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
              Access token
              <input autoFocus type="password" autoComplete="current-password" value={token} onChange={(e) => setToken(e.target.value)} className="rf-input"
                style={{ background: "var(--bg)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 8, padding: "10px 12px", font: "inherit" }} />
            </label>
            <button disabled={busy || !token} type="submit" className="rf-button rf-button--primary"
              style={{ padding: "10px 14px", opacity: busy || !token ? 0.45 : 1 }}>
              {busy ? "NEGOTIATING…" : "UNLOCK CHANNEL"}
            </button>
          </>
        )}
        {error && <div style={{ color: "var(--agent)", fontSize: 13 }}>{error}</div>}
        <p className="data" style={{ margin: 0 }}>Token exchange: HttpOnly session cookie. No browser JavaScript storage.</p>
        </div>
      </form>
    </div>
  );
}
