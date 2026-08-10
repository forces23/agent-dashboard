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
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: "var(--bg)", display: "grid", placeItems: "center", padding: 24 }}>
      <form onSubmit={submit} className="panel" style={{ width: "min(420px, 100%)", padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
        <div>
          <h1 style={{ fontSize: 22 }}>Agent OS</h1>
          <p className="data" style={{ margin: "4px 0 0" }}>personal AI control plane</p>
        </div>
        {setup ? (
          <div style={{ border: "1px solid var(--agent)", borderRadius: 8, padding: 10, color: "var(--agent)", fontSize: 13 }}>
            Production is locked. Set <code>AGENT_OS_ACCESS_TOKEN</code> on the server, then restart it.
          </div>
        ) : (
          <>
            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
              Access token
              <input autoFocus type="password" autoComplete="current-password" value={token} onChange={(e) => setToken(e.target.value)}
                style={{ background: "var(--bg)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 8, padding: "10px 12px", font: "inherit" }} />
            </label>
            <button disabled={busy || !token} type="submit"
              style={{ background: "var(--core)", color: "#0B0E14", border: 0, borderRadius: 8, padding: "10px 14px", fontWeight: 700, cursor: busy ? "default" : "pointer", opacity: busy || !token ? 0.55 : 1 }}>
              {busy ? "Unlocking…" : "Unlock"}
            </button>
          </>
        )}
        {error && <div style={{ color: "var(--agent)", fontSize: 13 }}>{error}</div>}
        <p className="data" style={{ margin: 0 }}>The token is exchanged for an HttpOnly session cookie and is not stored in browser JavaScript.</p>
      </form>
    </div>
  );
}
