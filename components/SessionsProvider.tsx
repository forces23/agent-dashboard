"use client";
import { createContext, useContext, useEffect, useState } from "react";
import type { Session } from "./SessionView";

const KEY = "agentos.sessions.v1";
function newSession(): Session {
  return { id: crypto.randomUUID(), title: "New session", target: { kind: "auto" }, messages: [] };
}

type Ctx = {
  sessions: Session[];
  activeId: string | null;
  localModels: string[];
  loaded: boolean;
  setActiveId: (id: string) => void;
  addSession: () => string;
  removeSession: (id: string) => void;
  updateSession: (id: string, updater: (s: Session) => Session) => void;
};

const SessionsContext = createContext<Ctx | null>(null);
export function useSessions() {
  const c = useContext(SessionsContext);
  if (!c) throw new Error("useSessions must be used inside <SessionsProvider>");
  return c;
}

// Holds all chat sessions so both the sidebar (list) and the main area (active
// session) share one source of truth. Persisted to localStorage.
export default function SessionsProvider({ children }: { children: React.ReactNode }) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [localModels, setLocalModels] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const saved: Session[] = JSON.parse(localStorage.getItem(KEY) || "[]");
      if (saved.length) { setSessions(saved); setActiveId(saved[0].id); }
      else { const s = newSession(); setSessions([s]); setActiveId(s.id); }
    } catch {
      const s = newSession(); setSessions([s]); setActiveId(s.id);
    }
    setLoaded(true);
    fetch("/api/models/local").then((r) => r.json()).then((d) => setLocalModels(d.models ?? [])).catch(() => {});
  }, []);

  useEffect(() => { if (loaded) localStorage.setItem(KEY, JSON.stringify(sessions)); }, [sessions, loaded]);

  function addSession() { const s = newSession(); setSessions((p) => [...p, s]); setActiveId(s.id); return s.id; }
  function removeSession(id: string) {
    setSessions((p) => {
      const next = p.filter((s) => s.id !== id);
      if (next.length === 0) { const s = newSession(); setActiveId(s.id); return [s]; }
      if (id === activeId) setActiveId(next[0].id);
      return next;
    });
  }
  function updateSession(id: string, updater: (s: Session) => Session) {
    setSessions((p) => p.map((s) => (s.id === id ? updater(s) : s)));
  }

  return (
    <SessionsContext.Provider value={{ sessions, activeId, localModels, loaded, setActiveId, addSession, removeSession, updateSession }}>
      {children}
    </SessionsContext.Provider>
  );
}
