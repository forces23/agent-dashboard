import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { targetSchema, type ConversationCompaction, type ConversationMessage, type ConversationSession, type ConversationTarget, type MessageRole, type MessageStatus } from "./conversation-contracts";

const SCHEMA_VERSION = 4;
const DEFAULT_PATH = join(process.cwd(), "data", "agent-os.sqlite");

type Row = Record<string, unknown>;
function text(row: Row, key: string): string | undefined {
  return typeof row[key] === "string" ? row[key] as string : undefined;
}
function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== "string" || !value) return fallback;
  try { return JSON.parse(value) as T; } catch { return fallback; }
}

function migrate(db: DatabaseSync) {
  db.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  let version = Number((db.prepare("PRAGMA user_version").get() as Row).user_version ?? 0);
  if (version > SCHEMA_VERSION) throw new Error(`Conversation database version ${version} is newer than supported ${SCHEMA_VERSION}`);
  if (version === 0) {
    db.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE sessions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        target_json TEXT NOT NULL,
        folder TEXT,
        permission_mode TEXT,
        claude_session_id TEXT,
        compact_context TEXT,
        context_budget_tokens INTEGER NOT NULL DEFAULT 64000 CHECK(context_budget_tokens BETWEEN 1000 AND 2000000),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE messages (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        ordinal INTEGER NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('user','assistant','system','summary')),
        content TEXT NOT NULL,
        status TEXT CHECK(status IS NULL OR status IN ('error','aborted','timeout','compacted')),
        sources_json TEXT,
        images_json TEXT,
        model TEXT,
        category TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(session_id, ordinal)
      );
      CREATE TABLE compactions (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        summary_message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
        first_ordinal INTEGER NOT NULL,
        last_ordinal INTEGER NOT NULL,
        source_token_estimate INTEGER NOT NULL,
        summary_token_estimate INTEGER NOT NULL,
        model TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX messages_session_ordinal ON messages(session_id, ordinal);
      CREATE VIRTUAL TABLE conversation_fts USING fts5(session_id UNINDEXED, message_id UNINDEXED, title, content, tokenize='unicode61');
      CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
      INSERT INTO schema_migrations (version, applied_at) VALUES (1, datetime('now')), (2, datetime('now')), (3, datetime('now')), (4, datetime('now'));
      PRAGMA user_version = 4;
      COMMIT;
    `);
    version = 4;
  }
  if (version === 1) {
    db.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
      INSERT INTO schema_migrations (version, applied_at) VALUES (1, datetime('now')), (2, datetime('now')), (3, datetime('now'));
      INSERT INTO conversation_fts (session_id, message_id, title, content) SELECT id, '', title, '' FROM sessions;
      PRAGMA user_version = 3;
      COMMIT;
    `);
    version = 3;
  }
  if (version === 2) {
    db.exec(`
      BEGIN IMMEDIATE;
      INSERT INTO conversation_fts (session_id, message_id, title, content)
        SELECT id, '', title, '' FROM sessions WHERE id NOT IN (SELECT session_id FROM conversation_fts WHERE message_id = '');
      INSERT INTO schema_migrations (version, applied_at) VALUES (3, datetime('now'));
      PRAGMA user_version = 3;
      COMMIT;
    `);
    version = 3;
  }
  if (version === 3) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      BEGIN IMMEDIATE;
      CREATE TABLE messages_v4 (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        ordinal INTEGER NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('user','assistant','system','summary')),
        content TEXT NOT NULL,
        status TEXT CHECK(status IS NULL OR status IN ('error','aborted','timeout','compacted')),
        sources_json TEXT,
        images_json TEXT,
        model TEXT,
        category TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(session_id, ordinal)
      );
      INSERT INTO messages_v4 SELECT id,session_id,ordinal,role,content,status,sources_json,images_json,model,category,created_at FROM messages;
      DROP TABLE messages;
      ALTER TABLE messages_v4 RENAME TO messages;
      CREATE INDEX messages_session_ordinal ON messages(session_id, ordinal);
      INSERT INTO schema_migrations (version, applied_at) VALUES (4, datetime('now'));
      PRAGMA user_version = 4;
      COMMIT;
      PRAGMA foreign_keys = ON;
    `);
    version = 4;
  }
}

function messageFromRow(row: Row): ConversationMessage {
  return {
    id: String(row.id), sessionId: String(row.session_id), ordinal: Number(row.ordinal),
    role: String(row.role) as MessageRole, content: String(row.content),
    ...(text(row, "status") ? { status: text(row, "status") as MessageStatus } : {}),
    ...(text(row, "sources_json") ? { sources: parseJson(text(row, "sources_json"), []) } : {}),
    ...(text(row, "images_json") ? { images: parseJson(text(row, "images_json"), []) } : {}),
    ...(text(row, "model") ? { model: text(row, "model") } : {}),
    ...(text(row, "category") ? { category: text(row, "category") } : {}),
    createdAt: String(row.created_at),
  };
}

function compactionFromRow(row: Row): ConversationCompaction {
  return {
    id: String(row.id), sessionId: String(row.session_id), summaryMessageId: String(row.summary_message_id),
    firstOrdinal: Number(row.first_ordinal), lastOrdinal: Number(row.last_ordinal), sourceTokenEstimate: Number(row.source_token_estimate),
    summaryTokenEstimate: Number(row.summary_token_estimate), model: String(row.model), createdAt: String(row.created_at),
  };
}

export function openConversationRepository(path = DEFAULT_PATH) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  migrate(db);
  const getMessages = (sessionId: string) => (db.prepare("SELECT * FROM messages WHERE session_id = ? ORDER BY ordinal").all(sessionId) as Row[]).map(messageFromRow);
  const getSession = (id: string): ConversationSession | null => {
    const row = db.prepare("SELECT * FROM sessions WHERE id = ?").get(id) as Row | undefined;
    if (!row) return null;
    const target = targetSchema.parse(parseJson(row.target_json, { kind: "auto" }));
    return {
      id: String(row.id), title: String(row.title), target,
      ...(text(row, "folder") ? { folder: text(row, "folder") } : {}),
      ...(text(row, "permission_mode") ? { permissionMode: text(row, "permission_mode") } : {}),
      ...(text(row, "claude_session_id") ? { claudeSessionId: text(row, "claude_session_id") } : {}),
      ...(text(row, "compact_context") ? { compactContext: text(row, "compact_context") } : {}),
      contextBudgetTokens: Number(row.context_budget_tokens), createdAt: String(row.created_at), updatedAt: String(row.updated_at),
      messages: getMessages(id),
    };
  };
  return {
    schemaVersion: () => Number((db.prepare("PRAGMA user_version").get() as Row).user_version),
    migrationVersions: () => (db.prepare("SELECT version FROM schema_migrations ORDER BY version").all() as Row[]).map((row) => Number(row.version)),
    foreignKeyViolations: () => db.prepare("PRAGMA foreign_key_check").all(),
    createSession(input: { id: string; title: string; target: ConversationTarget; folder?: string; permissionMode?: string; claudeSessionId?: string; compactContext?: string; contextBudgetTokens?: number; createdAt?: string }) {
      const now = input.createdAt ?? new Date().toISOString();
      const inserted = db.prepare(`INSERT INTO sessions (id,title,target_json,folder,permission_mode,claude_session_id,compact_context,context_budget_tokens,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`).run(input.id, input.title, JSON.stringify(targetSchema.parse(input.target)), input.folder ?? null, input.permissionMode ?? null, input.claudeSessionId ?? null, input.compactContext ?? null, input.contextBudgetTokens ?? 64000, now, now);
      if (inserted.changes) db.prepare("INSERT INTO conversation_fts (session_id,message_id,title,content) VALUES (?, '', ?, '')").run(input.id, input.title);
      return getSession(input.id);
    },
    getSession,
    listSessions(): ConversationSession[] {
      return (db.prepare("SELECT id FROM sessions ORDER BY updated_at DESC, id").all() as Row[]).map((r) => getSession(String(r.id))).filter((s): s is ConversationSession => !!s);
    },
    updateSession(id: string, patch: { title?: string; target?: ConversationTarget; folder?: string | null; permissionMode?: string | null; claudeSessionId?: string | null; compactContext?: string | null; contextBudgetTokens?: number }) {
      const current = getSession(id);
      if (!current) return null;
      const now = new Date().toISOString();
      const title = patch.title ?? current.title;
      db.prepare(`UPDATE sessions SET title=?, target_json=?, folder=?, permission_mode=?, claude_session_id=?, compact_context=?, context_budget_tokens=?, updated_at=? WHERE id=?`).run(
        title, JSON.stringify(targetSchema.parse(patch.target ?? current.target)), patch.folder === undefined ? current.folder ?? null : patch.folder,
        patch.permissionMode === undefined ? current.permissionMode ?? null : patch.permissionMode,
        patch.claudeSessionId === undefined ? current.claudeSessionId ?? null : patch.claudeSessionId,
        patch.compactContext === undefined ? current.compactContext ?? null : patch.compactContext,
        patch.contextBudgetTokens ?? current.contextBudgetTokens, now, id,
      );
      db.prepare("UPDATE conversation_fts SET title = ? WHERE session_id = ?").run(title, id);
      return getSession(id);
    },
    addMessage(input: { id: string; sessionId: string; role: MessageRole; content: string; status?: MessageStatus; sources?: { title: string; url: string }[]; images?: string[]; model?: string; category?: string; createdAt?: string }) {
      const existing = db.prepare("SELECT * FROM messages WHERE id = ?").get(input.id) as Row | undefined;
      if (existing) return messageFromRow(existing);
      db.exec("BEGIN IMMEDIATE");
      try {
        const next = Number((db.prepare("SELECT COALESCE(MAX(ordinal), -1) + 1 AS next FROM messages WHERE session_id = ?").get(input.sessionId) as Row).next);
        const now = input.createdAt ?? new Date().toISOString();
        db.prepare(`INSERT INTO messages (id,session_id,ordinal,role,content,status,sources_json,images_json,model,category,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(input.id, input.sessionId, next, input.role, input.content, input.status ?? null, input.sources ? JSON.stringify(input.sources) : null, input.images ? JSON.stringify(input.images) : null, input.model ?? null, input.category ?? null, now);
        const title = String((db.prepare("SELECT title FROM sessions WHERE id = ?").get(input.sessionId) as Row).title);
        db.prepare("INSERT INTO conversation_fts (session_id,message_id,title,content) VALUES (?,?,?,?)").run(input.sessionId, input.id, title, input.content);
        db.prepare("UPDATE sessions SET updated_at = ? WHERE id = ?").run(now, input.sessionId);
        db.exec("COMMIT");
        return messageFromRow(db.prepare("SELECT * FROM messages WHERE id = ?").get(input.id) as Row);
      } catch (error) { db.exec("ROLLBACK"); throw error; }
    },
    deleteSession(id: string) {
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare("DELETE FROM conversation_fts WHERE session_id = ?").run(id);
        db.prepare("DELETE FROM sessions WHERE id = ?").run(id);
        db.exec("COMMIT");
      } catch (error) { db.exec("ROLLBACK"); throw error; }
    },
    clearMessages(sessionId: string) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const title = String((db.prepare("SELECT title FROM sessions WHERE id = ?").get(sessionId) as Row).title);
        db.prepare("DELETE FROM compactions WHERE session_id = ?").run(sessionId);
        db.prepare("DELETE FROM conversation_fts WHERE session_id = ?").run(sessionId);
        const changes = Number(db.prepare("DELETE FROM messages WHERE session_id = ?").run(sessionId).changes);
        db.prepare("INSERT INTO conversation_fts (session_id,message_id,title,content) VALUES (?, '', ?, '')").run(sessionId, title);
        db.prepare("UPDATE sessions SET updated_at = ? WHERE id = ?").run(new Date().toISOString(), sessionId);
        db.exec("COMMIT");
        return changes;
      } catch (error) { db.exec("ROLLBACK"); throw error; }
    },
    search(query: string, limit = 20) {
      const fts = `"${query.replace(/"/g, '""')}"`;
      return (db.prepare(`SELECT session_id, message_id, title, snippet(conversation_fts, 3, '[', ']', '…', 20) AS snippet, bm25(conversation_fts) AS rank FROM conversation_fts WHERE conversation_fts MATCH ? ORDER BY rank, session_id LIMIT ?`).all(fts, limit) as Row[]).map((r) => ({
        sessionId: String(r.session_id), messageId: String(r.message_id), title: String(r.title), snippet: String(r.snippet), rank: Number(r.rank),
      }));
    },
    exportSession(id: string) {
      const session = getSession(id);
      if (!session) throw new Error("Session not found");
      const { messages, ...metadata } = session;
      const compactions = (db.prepare("SELECT * FROM compactions WHERE session_id = ? ORDER BY created_at").all(id) as Row[]).map(compactionFromRow);
      return { version: 1 as const, exportedAt: new Date().toISOString(), sessions: [metadata], messages, compactions };
    },
    importBundle(bundle: { version: number; sessions: Omit<ConversationSession, "messages">[]; messages: ConversationMessage[]; compactions?: ConversationCompaction[] }) {
      if (bundle.version !== 1) throw new Error("Unsupported conversation export version");
      let sessionsAdded = 0; let messagesAdded = 0; let skipped = 0;
      db.exec("BEGIN IMMEDIATE");
      try {
        for (const session of bundle.sessions) {
          const exists = db.prepare("SELECT * FROM sessions WHERE id=?").get(session.id) as Row | undefined;
          if (exists) {
            const existingTarget = targetSchema.parse(parseJson(exists.target_json, { kind: "auto" }));
            if (String(exists.title) !== session.title || JSON.stringify(existingTarget) !== JSON.stringify(session.target)
              || text(exists, "folder") !== (session.folder ?? undefined) || text(exists, "permission_mode") !== (session.permissionMode ?? undefined)
              || text(exists, "claude_session_id") !== (session.claudeSessionId ?? undefined) || text(exists, "compact_context") !== (session.compactContext ?? undefined)
              || Number(exists.context_budget_tokens) !== session.contextBudgetTokens) throw new Error(`Session id collision: ${session.id}`);
            skipped++; continue;
          }
          db.prepare(`INSERT INTO sessions (id,title,target_json,folder,permission_mode,claude_session_id,compact_context,context_budget_tokens,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`).run(
            session.id, session.title, JSON.stringify(targetSchema.parse(session.target)), session.folder ?? null, session.permissionMode ?? null, session.claudeSessionId ?? null, session.compactContext ?? null, session.contextBudgetTokens, session.createdAt, session.updatedAt,
          );
          db.prepare("INSERT INTO conversation_fts (session_id,message_id,title,content) VALUES (?, '', ?, '')").run(session.id, session.title);
          sessionsAdded++;
        }
        for (const message of bundle.messages) {
          const exists = db.prepare("SELECT * FROM messages WHERE id=?").get(message.id) as Row | undefined;
          if (exists) {
            const current = messageFromRow(exists);
            if (current.sessionId !== message.sessionId || current.ordinal !== message.ordinal || current.role !== message.role || current.content !== message.content
              || current.status !== (message.status ?? undefined) || JSON.stringify(current.sources ?? []) !== JSON.stringify(message.sources ?? [])
              || JSON.stringify(current.images ?? []) !== JSON.stringify(message.images ?? []) || current.model !== (message.model ?? undefined) || current.category !== (message.category ?? undefined)) throw new Error(`Message id collision: ${message.id}`);
            skipped++; continue;
          }
          if (!db.prepare("SELECT 1 FROM sessions WHERE id=?").get(message.sessionId)) throw new Error(`Missing session for message ${message.id}`);
          db.prepare(`INSERT INTO messages (id,session_id,ordinal,role,content,status,sources_json,images_json,model,category,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(
            message.id, message.sessionId, message.ordinal, message.role, message.content, message.status ?? null, message.sources ? JSON.stringify(message.sources) : null, message.images ? JSON.stringify(message.images) : null, message.model ?? null, message.category ?? null, message.createdAt,
          );
          const title = String((db.prepare("SELECT title FROM sessions WHERE id=?").get(message.sessionId) as Row).title);
          db.prepare("INSERT INTO conversation_fts (session_id,message_id,title,content) VALUES (?,?,?,?)").run(message.sessionId, message.id, title, message.content);
          messagesAdded++;
        }
        for (const compact of bundle.compactions ?? []) {
          const exists = db.prepare("SELECT * FROM compactions WHERE id = ?").get(compact.id) as Row | undefined;
          if (exists) {
            const current = compactionFromRow(exists);
            if (current.sessionId !== compact.sessionId || current.summaryMessageId !== compact.summaryMessageId || current.firstOrdinal !== compact.firstOrdinal
              || current.lastOrdinal !== compact.lastOrdinal || current.sourceTokenEstimate !== compact.sourceTokenEstimate
              || current.summaryTokenEstimate !== compact.summaryTokenEstimate || current.model !== compact.model) throw new Error(`Compaction id collision: ${compact.id}`);
            skipped++; continue;
          }
          if (!db.prepare("SELECT 1 FROM messages WHERE id = ? AND session_id = ?").get(compact.summaryMessageId, compact.sessionId)) throw new Error(`Missing summary message for compaction ${compact.id}`);
          db.prepare(`INSERT INTO compactions (id,session_id,summary_message_id,first_ordinal,last_ordinal,source_token_estimate,summary_token_estimate,model,created_at) VALUES (?,?,?,?,?,?,?,?,?)`).run(
            compact.id, compact.sessionId, compact.summaryMessageId, compact.firstOrdinal, compact.lastOrdinal, compact.sourceTokenEstimate, compact.summaryTokenEstimate, compact.model, compact.createdAt,
          );
        }
        db.exec("COMMIT");
        return { sessions: sessionsAdded, messages: messagesAdded, skipped };
      } catch (error) { db.exec("ROLLBACK"); throw error; }
    },
    addCompaction(input: { id: string; sessionId: string; summaryMessageId: string; content: string; firstOrdinal: number; lastOrdinal: number; sourceTokenEstimate: number; summaryTokenEstimate: number; model: string }) {
      const existing = db.prepare("SELECT * FROM messages WHERE id = ?").get(input.summaryMessageId) as Row | undefined;
      if (existing) return messageFromRow(existing);
      db.exec("BEGIN IMMEDIATE");
      try {
        const next = Number((db.prepare("SELECT COALESCE(MAX(ordinal), -1) + 1 AS next FROM messages WHERE session_id = ?").get(input.sessionId) as Row).next);
        const now = new Date().toISOString();
        db.prepare(`INSERT INTO messages (id,session_id,ordinal,role,content,status,model,created_at) VALUES (?,?,?,?,?,?,?,?)`).run(input.summaryMessageId, input.sessionId, next, "summary", input.content, "compacted", input.model, now);
        const title = String((db.prepare("SELECT title FROM sessions WHERE id = ?").get(input.sessionId) as Row).title);
        db.prepare("INSERT INTO conversation_fts (session_id,message_id,title,content) VALUES (?,?,?,?)").run(input.sessionId, input.summaryMessageId, title, input.content);
        db.prepare(`INSERT INTO compactions (id,session_id,summary_message_id,first_ordinal,last_ordinal,source_token_estimate,summary_token_estimate,model,created_at) VALUES (?,?,?,?,?,?,?,?,?)`).run(
          input.id, input.sessionId, input.summaryMessageId, input.firstOrdinal, input.lastOrdinal, input.sourceTokenEstimate, input.summaryTokenEstimate, input.model, now,
        );
        db.prepare("UPDATE sessions SET updated_at = ? WHERE id = ?").run(now, input.sessionId);
        db.exec("COMMIT");
        return messageFromRow(db.prepare("SELECT * FROM messages WHERE id = ?").get(input.summaryMessageId) as Row);
      } catch (error) { db.exec("ROLLBACK"); throw error; }
    },
    contextMessages(sessionId: string): ConversationMessage[] {
      const compact = db.prepare("SELECT * FROM compactions WHERE session_id=? ORDER BY created_at DESC, rowid DESC LIMIT 1").get(sessionId) as Row | undefined;
      if (!compact) return getMessages(sessionId);
      const summary = db.prepare("SELECT * FROM messages WHERE id=?").get(String(compact.summary_message_id)) as Row | undefined;
      const recent = db.prepare("SELECT * FROM messages WHERE session_id=? AND ordinal>? AND role!='summary' ORDER BY ordinal").all(sessionId, Number(compact.last_ordinal)) as Row[];
      return [...(summary ? [messageFromRow(summary)] : []), ...recent.map(messageFromRow)];
    },
    close: () => db.close(),
  };
}

let singleton: ReturnType<typeof openConversationRepository> | undefined;
export function conversations() {
  return singleton ??= openConversationRepository(process.env.AGENT_OS_DB_PATH || DEFAULT_PATH);
}
