"use client";
import { useSessions } from "./SessionsProvider";
import SessionView from "./SessionView";

// The main area now shows only the active session — the list lives in the sidebar.
export default function Workspace() {
  const { sessions, activeId, localModels, loaded, updateSession } = useSessions();
  if (!loaded) return null;
  const active = sessions.find((s) => s.id === activeId) ?? null;
  if (!active) return <p style={{ color: "var(--text-dim)" }}>No session selected — use “+ new” in the sidebar.</p>;
  return (
    <div className="rf-workspace-main" style={{ height: "calc(100vh - 52px)" }}>
      <SessionView key={active.id} session={active} localModels={localModels} onUpdate={(u) => updateSession(active.id, u)} />
    </div>
  );
}
