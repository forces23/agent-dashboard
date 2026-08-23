import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

const dir = mkdtempSync(join(tmpdir(), "agentos-session-routes-"));
process.env.AGENT_OS_DB_PATH = join(dir, "sessions.sqlite");
const id = "11111111-1111-4111-8111-111111111111";
const messageId = "22222222-2222-4222-8222-222222222222";

let collection: typeof import("../app/api/sessions/route");
let item: typeof import("../app/api/sessions/[id]/route");
let messages: typeof import("../app/api/sessions/[id]/messages/route");
let transfer: typeof import("../app/api/sessions/import/route");
let exported: typeof import("../app/api/sessions/[id]/export/route");

beforeAll(async () => {
  collection = await import("../app/api/sessions/route");
  item = await import("../app/api/sessions/[id]/route");
  messages = await import("../app/api/sessions/[id]/messages/route");
  transfer = await import("../app/api/sessions/import/route");
  exported = await import("../app/api/sessions/[id]/export/route");
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function req(path: string, method = "GET", body?: unknown) {
  return new NextRequest(`http://localhost${path}`, { method, ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) });
}
const ctx = { params: Promise.resolve({ id }) };

describe("session APIs", () => {
  it("creates, lists, updates, and reads a durable session", async () => {
    const created = await collection.POST(req("/api/sessions", "POST", { id, title: "New", target: { kind: "auto" } }));
    expect(created.status).toBe(201);
    const list = await collection.GET(req("/api/sessions"));
    expect((await list.json()).sessions).toHaveLength(1);
    expect((await item.PATCH(req(`/api/sessions/${id}`, "PATCH", { title: "Renamed" }), ctx)).status).toBe(200);
    const read = await item.GET(req(`/api/sessions/${id}`), ctx);
    expect((await read.json()).session.title).toBe("Renamed");
  });

  it("inserts messages idempotently and rejects malformed IDs", async () => {
    const first = await messages.POST(req(`/api/sessions/${id}/messages`, "POST", { id: messageId, role: "user", content: "hello" }), ctx);
    const second = await messages.POST(req(`/api/sessions/${id}/messages`, "POST", { id: messageId, role: "user", content: "hello" }), ctx);
    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    const bad = await item.GET(req("/api/sessions/bad"), { params: Promise.resolve({ id: "bad" }) });
    expect(bad.status).toBe(400);
  });

  it("searches, exports, and idempotently imports a session bundle", async () => {
    const search = await collection.GET(req("/api/sessions?query=hello"));
    expect((await search.json()).results[0].messageId).toBe(messageId);
    const bundleResponse = await exported.GET(req(`/api/sessions/${id}/export`), ctx);
    const bundle = await bundleResponse.json();
    expect(bundle.version).toBe(1);
    const imported = await transfer.POST(req("/api/sessions/import", "POST", bundle));
    expect(imported.status).toBe(200);
    expect((await imported.json()).result.skipped).toBe(2);
  });

  it("rejects oversized imports before parsing the archive", async () => {
    const response = await transfer.POST(new NextRequest("http://localhost/api/sessions/import", { method: "POST", headers: { "content-type": "application/json", "content-length": String(26 * 1024 * 1024) }, body: "{}" }));
    expect(response.status).toBe(413);
  });
});
