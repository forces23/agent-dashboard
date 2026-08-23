"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { Session, Source } from "./SessionView";
import { legacySessionsToBundle } from "@/lib/session-import";

const KEY = "agentos.sessions.v1";
const MIGRATED_KEY = "agentos.sessions.v1.migrated";
const ACTIVE_KEY = "agentos.active-session.v1";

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
  return { id: crypto.randomUUID(), title: "New session", target: { kind: "auto" }, messages: [], contextBudgetTokens: 64_000 };
}
function createPayload(session: Session) {
  const { messages: _messages, createdAt: _createdAt, updatedAt: _updatedAt, ...payload } = session;
  return payload;
}

type Ctx = {
  sessions: Session[];
  activeId: string | null;
  localModels: string[];
  loaded: boolean;
  syncError: string | null;
  setActiveId: (id: string) => void;
  addSession: () => string;
  removeSession: (id: string) => void;
  updateSession: (id: string, updater: (s: Session) => Session) => Promise<void>;
  /** In-flight streamed replies, keyed by session id — survives page navigation. */
  runs: Record<string, Run>;
  patchRun: (id: string, patch: Partial<Run>) => void;
  endRun: (id: string) => void;
  setRunController: (id: string, controller: AbortController) => void;
  abortRun: (id: string) => void;
};

const SessionsContext = createContext<Ctx | null>(null);
export function useSessions() {
  const c = useContext(SessionsContext);
  if (!c) throw new Error("useSessions must be used inside <SessionsProvider>");
  return c;
}

// Holds an optimistic browser cache while the authenticated SQLite API remains
// authoritative. localStorage is read only for one-time legacy migration.
export default function SessionsProvider({ children }: { children: React.ReactNode }) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [localModels, setLocalModels] = useState<string[]>([]);
  const [runs, setRuns] = useState<Record<string, Run>>({});
  const controllers = useRef<Record<string, AbortController>>({});
  const sessionsRef = useRef<Session[]>([]);
  const persistenceQueue = useRef<Record<string, Promise<void>>>({});
  const [loaded, setLoaded] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        let legacy: Session[] = [];
        let durable: Session[] | null = null;
        try { legacy = JSON.parse(localStorage.getItem(KEY) || "[]") as Session[]; } catch { /* retain malformed source for manual recovery */ }
        if (legacy.length && !localStorage.getItem(MIGRATED_KEY)) {
          const bundle = legacySessionsToBundle(legacy);
          const imported = await fetch("/api/sessions/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(bundle) });
          if (!imported.ok) throw new Error((await imported.json()).error || "Legacy session migration failed.");
          const verified = await fetch("/api/sessions");
          if (!verified.ok) throw new Error("Migration verification could not read durable sessions.");
          durable = (await verified.json()).sessions as Session[];
          for (const source of bundle.sessions) {
            const saved = durable.find((session) => session.id === source.id);
            if (!saved) throw new Error(`Migration verification failed for ${source.title}.`);
            const expectedIds = bundle.messages.filter((message) => message.sessionId === source.id).map((message) => message.id);
            if (!expectedIds.every((id) => saved.messages.some((message) => message.id === id))) throw new Error(`Migration verification found missing messages in ${source.title}.`);
          }
          localStorage.setItem(MIGRATED_KEY, new Date().toISOString());
        }
        if (!durable) {
          const response = await fetch("/api/sessions");
          if (!response.ok) throw new Error("Could not load durable sessions.");
          durable = (await response.json()).sessions as Session[];
        }
        if (!durable.length) {
          const session = newSession();
          const created = await fetch("/api/sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(createPayload(session)) });
          if (!created.ok) throw new Error("Could not create the initial session.");
          durable = [(await created.json()).session as Session];
        }
        if (!cancelled) {
          sessionsRef.current = durable;
          setSessions(durable);
          const preferred = localStorage.getItem(ACTIVE_KEY);
          setActiveId(durable.some((s) => s.id === preferred) ? preferred : durable[0].id);
        }
      } catch (error) {
        if (!cancelled) setSyncError(error instanceof Error ? error.message : "Conversation sync failed.");
      } finally { if (!cancelled) setLoaded(true); }
    }
    void load();
    fetch("/api/models/local").then((r) => r.json()).then((d) => setLocalModels(d.models ?? [])).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => { if (loaded && activeId) localStorage.setItem(ACTIVE_KEY, activeId); }, [activeId, loaded]);

  function addSession() {
    const s = newSession(); sessionsRef.current = [...sessionsRef.current, s]; setSessions(sessionsRef.current); setActiveId(s.id);
    void fetch("/api/sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(createPayload(s)) }).then((r) => { if (!r.ok) throw new Error("Session create failed."); }).catch((e) => setSyncError(String(e)));
    return s.id;
  }
  function removeSession(id: string) {
    abortRun(id);
    endRun(id);
    const pending = persistenceQueue.current[id] ?? Promise.resolve();
    void pending.then(() => fetch(`/api/sessions/${id}`, { method: "DELETE" })).then((r) => { if (!r.ok) throw new Error("Session delete failed."); delete persistenceQueue.current[id]; }).catch((e) => setSyncError(String(e)));
    setSessions((p) => {
      const next = p.filter((s) => s.id !== id);
      if (next.length === 0) {
        const s = newSession(); setActiveId(s.id);
        sessionsRef.current = [s];
        void fetch("/api/sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(createPayload(s)) }).then((r) => { if (!r.ok) throw new Error("Replacement session create failed."); }).catch((e) => setSyncError(String(e)));
        return [s];
      }
      if (id === activeId) setActiveId(next[0].id);
      sessionsRef.current = next;
      return next;
    });
  }
  function updateSession(id: string, updater: (s: Session) => Session) {
    const current = sessionsRef.current.find((session) => session.id === id);
    if (!current) return Promise.resolve();
    const raw = updater(current);
    const next = { ...raw, messages: raw.messages.map((message) => ({ ...message, id: message.id ?? crypto.randomUUID(), createdAt: message.createdAt ?? new Date().toISOString() })) };
    sessionsRef.current = sessionsRef.current.map((session) => session.id === id ? next : session);
    setSessions(sessionsRef.current);
    const previous = persistenceQueue.current[id] ?? Promise.resolve();
    const persisted = previous.then(async () => {
      const metadata = { title: next.title, target: next.target, folder: next.folder ?? null, permissionMode: next.permissionMode ?? null, claudeSessionId: next.claudeSessionId ?? null, compactContext: next.compactContext ?? null, contextBudgetTokens: next.contextBudgetTokens ?? 64_000 };
      const updated = await fetch(`/api/sessions/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(metadata) });
      if (!updated.ok) throw new Error("Session update failed.");
      if (next.messages.length < current.messages.length) {
        const cleared = await fetch(`/api/sessions/${id}/messages`, { method: "DELETE" });
        if (!cleared.ok) throw new Error("Conversation clear failed.");
        for (const message of next.messages) {
          const saved = await fetch(`/api/sessions/${id}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(message) });
          if (!saved.ok) throw new Error("Message restoration failed.");
        }
        return;
      }
      for (const message of next.messages.slice(current.messages.length)) {
        const saved = await fetch(`/api/sessions/${id}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(message) });
        if (!saved.ok) throw new Error("Message persistence failed.");
      }
    }).catch((error) => { setSyncError(String(error)); });
    persistenceQueue.current[id] = persisted;
    return persisted;
  }

  function patchRun(id: string, patch: Partial<Run>) {
    setRuns((r) => ({ ...r, [id]: { ...EMPTY_RUN, ...r[id], ...patch } }));
  }
  function endRun(id: string) {
    delete controllers.current[id];
    setRuns((r) => { const next = { ...r }; delete next[id]; return next; });
  }
  function setRunController(id: string, controller: AbortController) {
    controllers.current[id]?.abort();
    controllers.current[id] = controller;
  }
  function abortRun(id: string) {
    controllers.current[id]?.abort(new DOMException("user stopped", "AbortError"));
  }

  return (
    <SessionsContext.Provider value={{ sessions, activeId, localModels, loaded, syncError, setActiveId, addSession, removeSession, updateSession, runs, patchRun, endRun, setRunController, abortRun }}>
      {children}
    </SessionsContext.Provider>
  );
}
