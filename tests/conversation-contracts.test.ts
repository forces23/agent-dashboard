import { describe, expect, it } from "vitest";
import { conversationImportSchema, messageCreateSchema, sessionCreateSchema, sessionUpdateSchema } from "../lib/conversation-contracts";

const id = "11111111-1111-4111-8111-111111111111";

describe("conversation API contracts", () => {
  it("strictly validates session and message mutations", () => {
    expect(sessionCreateSchema.parse({ id, title: "New", target: { kind: "auto" } }).contextBudgetTokens).toBe(64000);
    expect(() => sessionCreateSchema.parse({ id, title: "New", target: { kind: "auto" }, surprise: true })).toThrow();
    expect(sessionUpdateSchema.safeParse({ contextBudgetTokens: 999 }).success).toBe(false);
    expect(messageCreateSchema.safeParse({ id, role: "user", content: "hello" }).success).toBe(true);
    expect(messageCreateSchema.safeParse({ id: "bad", role: "tool", content: "hello" }).success).toBe(false);
  });

  it("bounds and versions import bundles", () => {
    const session = { id, title: "New", target: { kind: "auto" }, contextBudgetTokens: 64000, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    expect(conversationImportSchema.safeParse({ version: 1, sessions: [session], messages: [] }).success).toBe(true);
    expect(conversationImportSchema.safeParse({ version: 2, sessions: [session], messages: [] }).success).toBe(false);
  });
});
