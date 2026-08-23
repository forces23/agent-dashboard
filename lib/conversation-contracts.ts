import { z } from "zod";

export const uuidSchema = z.string().uuid();
export const targetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("auto") }).strict(),
  z.object({ kind: z.literal("subscription") }).strict(),
  z.object({ kind: z.literal("openrouter"), model: z.string().min(1).max(300) }).strict(),
  z.object({ kind: z.literal("local"), model: z.string().min(1).max(300) }).strict(),
]);
export const messageStatusSchema = z.enum(["error", "aborted", "timeout", "compacted"]);
export const messageRoleSchema = z.enum(["user", "assistant", "system", "summary"]);
const sourceSchema = z.object({ title: z.string().max(500), url: z.string().url().max(5000) }).strict();
const optionalNullableText = (max: number) => z.string().max(max).nullable().optional();
export const sessionCreateSchema = z.object({
  id: uuidSchema,
  title: z.string().trim().min(1).max(500),
  target: targetSchema,
  folder: z.string().min(1).max(4096).optional(),
  permissionMode: z.enum(["default", "acceptEdits", "plan"]).optional(),
  claudeSessionId: uuidSchema.optional(),
  compactContext: z.string().max(500_000).optional(),
  contextBudgetTokens: z.number().int().min(1000).max(2_000_000).default(64_000),
}).strict();
export const sessionUpdateSchema = z.object({
  title: z.string().trim().min(1).max(500).optional(),
  target: targetSchema.optional(),
  folder: optionalNullableText(4096),
  permissionMode: z.enum(["default", "acceptEdits", "plan"]).nullable().optional(),
  claudeSessionId: uuidSchema.nullable().optional(),
  compactContext: z.string().max(500_000).nullable().optional(),
  contextBudgetTokens: z.number().int().min(1000).max(2_000_000).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "At least one field is required");
export const messageCreateSchema = z.object({
  id: uuidSchema,
  role: messageRoleSchema,
  content: z.string().max(500_000),
  status: messageStatusSchema.optional(),
  sources: z.array(sourceSchema).max(100).optional(),
  images: z.array(z.string().max(5000)).max(32).optional(),
  model: z.string().max(300).optional(),
  category: z.string().max(100).optional(),
  createdAt: z.string().datetime().optional(),
}).strict();
const exportedSessionSchema = sessionCreateSchema.extend({
  createdAt: z.string().datetime(), updatedAt: z.string().datetime(),
}).strict();
const exportedMessageSchema = messageCreateSchema.extend({
  sessionId: uuidSchema, ordinal: z.number().int().min(0), createdAt: z.string().datetime(),
}).strict();
export const conversationCompactionSchema = z.object({
  id: uuidSchema, sessionId: uuidSchema, summaryMessageId: uuidSchema,
  firstOrdinal: z.number().int().min(0), lastOrdinal: z.number().int().min(0),
  sourceTokenEstimate: z.number().int().min(0), summaryTokenEstimate: z.number().int().min(0),
  model: z.string().max(300), createdAt: z.string().datetime(),
}).strict();
export const conversationImportSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string().datetime().optional(),
  sessions: z.array(exportedSessionSchema).max(500),
  messages: z.array(exportedMessageSchema).max(50_000),
  compactions: z.array(conversationCompactionSchema).max(5_000).default([]),
}).strict();
export const compactRequestSchema = z.object({ keepRecent: z.number().int().min(2).max(50).default(8) }).strict();
export type ConversationTarget = z.infer<typeof targetSchema>;
export type MessageRole = z.infer<typeof messageRoleSchema>;
export type MessageStatus = z.infer<typeof messageStatusSchema>;
export type ConversationCompaction = z.infer<typeof conversationCompactionSchema>;

export type ConversationMessage = {
  id: string;
  sessionId: string;
  ordinal: number;
  role: MessageRole;
  content: string;
  status?: MessageStatus;
  sources?: { title: string; url: string }[];
  images?: string[];
  model?: string;
  category?: string;
  createdAt: string;
};

export type ConversationSession = {
  id: string;
  title: string;
  target: ConversationTarget;
  folder?: string;
  permissionMode?: string;
  claudeSessionId?: string;
  compactContext?: string;
  contextBudgetTokens: number;
  createdAt: string;
  updatedAt: string;
  messages: ConversationMessage[];
};
