import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { openConversationRepository } from "../lib/conversations";

const dirs: string[] = [];
function repo() {
  const dir = mkdtempSync(join(tmpdir(), "agentos-conversations-"));
  dirs.push(dir);
  return openConversationRepository(join(dir, "conversations.sqlite"));
}
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

const target = { kind: "auto" as const };

describe("conversation repository", () => {
  it("upgrades a version-2 database and backfills title search", () => {
    const dir = mkdtempSync(join(tmpdir(), "agentos-conversations-v2-"));
    dirs.push(dir);
    const path = join(dir, "conversations.sqlite");
    const legacy = new DatabaseSync(path);
    legacy.exec(`CREATE TABLE sessions (id TEXT PRIMARY KEY, title TEXT NOT NULL);
      CREATE TABLE messages (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, ordinal INTEGER NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL, status TEXT, sources_json TEXT, images_json TEXT, model TEXT, category TEXT, created_at TEXT NOT NULL, UNIQUE(session_id, ordinal));
      CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
      INSERT INTO schema_migrations VALUES (1, 'now'), (2, 'now');
      CREATE VIRTUAL TABLE conversation_fts USING fts5(session_id UNINDEXED, message_id UNINDEXED, title, content);
      INSERT INTO sessions VALUES ('11111111-1111-4111-8111-111111111111', 'Legacy title');
      PRAGMA user_version = 2;`);
    legacy.close();
    const upgraded = openConversationRepository(path);
    expect(upgraded.schemaVersion()).toBe(4);
    expect(upgraded.migrationVersions()).toEqual([1, 2, 3, 4]);
    expect(upgraded.search("Legacy")[0].title).toBe("Legacy title");
    upgraded.close();
  });

  it("migrates a fresh database and persists ordered session messages", () => {
    const db = repo();

    db.createSession({ id: "11111111-1111-4111-8111-111111111111", title: "First", target });
    db.addMessage({ id: "22222222-2222-4222-8222-222222222222", sessionId: "11111111-1111-4111-8111-111111111111", role: "user", content: "hello" });
    db.addMessage({ id: "33333333-3333-4333-8333-333333333333", sessionId: "11111111-1111-4111-8111-111111111111", role: "assistant", content: "hi", model: "test/model" });

    const session = db.getSession("11111111-1111-4111-8111-111111111111");
    expect(session?.title).toBe("First");
    expect(db.search("First")[0]).toMatchObject({ sessionId: session?.id, messageId: "" });
    expect(session?.messages.map((m) => [m.ordinal, m.role, m.content])).toEqual([[0, "user", "hello"], [1, "assistant", "hi"]]);
    expect(db.schemaVersion()).toBe(4);
    expect(db.clearMessages(session!.id)).toBe(2);
    expect(db.search("First")[0].messageId).toBe("");
    expect(db.addMessage({ id: "44444444-4444-4444-8444-444444444444", sessionId: session!.id, role: "assistant", content: "timed out", status: "timeout" }).status).toBe("timeout");
    db.close();
  });

  it("preserves messages and compaction foreign keys through the version-4 table migration", () => {
    const dir = mkdtempSync(join(tmpdir(), "agentos-conversations-v3-"));
    dirs.push(dir);
    const path = join(dir, "conversations.sqlite");
    const initial = openConversationRepository(path);
    initial.createSession({ id: "11111111-1111-4111-8111-111111111111", title: "Migrating", target });
    initial.addMessage({ id: "22222222-2222-4222-8222-222222222222", sessionId: "11111111-1111-4111-8111-111111111111", role: "user", content: "old" });
    initial.addCompaction({ id: "33333333-3333-4333-8333-333333333333", sessionId: "11111111-1111-4111-8111-111111111111", summaryMessageId: "44444444-4444-4444-8444-444444444444", firstOrdinal: 0, lastOrdinal: 0, content: "summary", sourceTokenEstimate: 1, summaryTokenEstimate: 1, model: "extractive-v1" });
    initial.close();
    const raw = new DatabaseSync(path);
    raw.exec("DELETE FROM schema_migrations WHERE version = 4; PRAGMA user_version = 3;");
    raw.close();
    const upgraded = openConversationRepository(path);
    expect(upgraded.contextMessages("11111111-1111-4111-8111-111111111111").map((message: { content: string }) => message.content)).toEqual(["summary"]);
    expect(upgraded.foreignKeyViolations()).toEqual([]);
    upgraded.deleteSession("11111111-1111-4111-8111-111111111111");
    expect(upgraded.getSession("11111111-1111-4111-8111-111111111111")).toBeNull();
    upgraded.close();
  });

  it("is idempotent by message id and cascades session deletion", () => {
    const db = repo();
    db.createSession({ id: "11111111-1111-4111-8111-111111111111", title: "First", target });
    const input = { id: "22222222-2222-4222-8222-222222222222", sessionId: "11111111-1111-4111-8111-111111111111", role: "user" as const, content: "hello" };
    db.addMessage(input);
    db.addMessage(input);
    expect(db.getSession(input.sessionId)?.messages).toHaveLength(1);
    db.deleteSession(input.sessionId);
    expect(db.getSession(input.sessionId)).toBeNull();
    db.close();
  });

  it("updates metadata, searches message content, and round-trips a versioned export", () => {
    const db = repo();
    const id = "11111111-1111-4111-8111-111111111111";
    db.createSession({ id, title: "First", target });
    db.addMessage({ id: "22222222-2222-4222-8222-222222222222", sessionId: id, role: "user", content: "remember the orbital launch checklist" });
    db.updateSession(id, { title: "Launch plan", contextBudgetTokens: 32000 });
    expect(db.search("orbital")[0]).toMatchObject({ sessionId: id, messageId: "22222222-2222-4222-8222-222222222222" });
    const bundle = db.exportSession(id);
    expect(bundle).toMatchObject({ version: 1, sessions: [{ title: "Launch plan", contextBudgetTokens: 32000 }] });

    const other = repo();
    expect(other.importBundle(bundle)).toEqual({ sessions: 1, messages: 1, skipped: 0 });
    expect(other.importBundle(bundle)).toEqual({ sessions: 0, messages: 0, skipped: 2 });
    expect(other.getSession(id)?.messages[0].content).toContain("orbital");
    const collision = structuredClone(bundle);
    collision.messages[0].content = "different payload with the same id";
    expect(() => other.importBundle(collision)).toThrow(/Message id collision/);
    const metadataCollision = structuredClone(bundle);
    metadataCollision.sessions[0].folder = "/different/workspace";
    expect(() => other.importBundle(metadataCollision)).toThrow(/Session id collision/);
    const statusCollision = structuredClone(bundle);
    statusCollision.messages[0].status = "error";
    expect(() => other.importBundle(statusCollision)).toThrow(/Message id collision/);
    expect(other.getSession(id)?.messages[0].content).toContain("orbital");
    other.close(); db.close();
  });

  it("selects a visible summary plus only messages after the compacted range", () => {
    const db = repo();
    const id = "11111111-1111-4111-8111-111111111111";
    db.createSession({ id, title: "First", target });
    for (let i = 0; i < 6; i++) db.addMessage({ id: `${String(i + 2).padStart(8, "0")}-2222-4222-8222-222222222222`, sessionId: id, role: i % 2 ? "assistant" : "user", content: `message ${i}` });
    db.addCompaction({ id: "99999999-9999-4999-8999-999999999999", sessionId: id, summaryMessageId: "88888888-8888-4888-8888-888888888888", content: "summary of messages 0-3", firstOrdinal: 0, lastOrdinal: 3, sourceTokenEstimate: 20, summaryTokenEstimate: 6, model: "extractive-v1" });
    expect(db.contextMessages(id).map((m) => m.content)).toEqual(["summary of messages 0-3", "message 4", "message 5"]);
    const archive = db.exportSession(id);
    expect(archive.compactions).toHaveLength(1);
    const restored = repo();
    restored.importBundle(archive);
    expect(restored.contextMessages(id).map((m) => m.content)).toEqual(["summary of messages 0-3", "message 4", "message 5"]);
    restored.close();
    db.close();
  });
});
