"use client";
import { createContext, useContext, useEffect, useState } from "react";
import type { Session, Source } from "./SessionView";

const KEY = "agentos.sessions.v1";

// An in-flight streamed reply. This lives HERE, not in SessionView, because the
// provider sits above the router in app/layout.tsx: navigate to /gallery mid-answer
// and SessionView unmounts, but the fetch loop keeps running — its setState calls
// need somewhere that's still mounted, or you come back to a blank chat while an
// image is quietly generating.
export type Run = {
  busy: boolean;
  streamText: string;
  steps: string[];
  sources: Source[];
  images: string[];
  pendingImage: boolean;
  error: string | null;
  /** Which model is answering, announced by the server as the stream opens. */
  model?: string;
  category?: string;
};

export const EMPTY_RUN: Run = { busy: false, streamText: "", steps: [], sources: [], images: [], pendingImage: false, error: null };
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
  /** In-flight streamed replies, keyed by session id — survives page navigation. */
  runs: Record<string, Run>;
  patchRun: (id: string, patch: Partial<Run>) => void;
  endRun: (id: string) => void;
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
  const [runs, setRuns] = useState<Record<string, Run>>({});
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
    endRun(id);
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

  function patchRun(id: string, patch: Partial<Run>) {
    setRuns((r) => ({ ...r, [id]: { ...EMPTY_RUN, ...r[id], ...patch } }));
  }
  function endRun(id: string) {
    setRuns((r) => { const next = { ...r }; delete next[id]; return next; });
  }

  return (
    <SessionsContext.Provider value={{ sessions, activeId, localModels, loaded, setActiveId, addSession, removeSession, updateSession, runs, patchRun, endRun }}>
      {children}
    </SessionsContext.Provider>
  );
}
