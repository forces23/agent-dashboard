import { z } from "zod";

const shortText = z.string().trim().min(1).max(500);
const optionalPath = z.string().trim().min(1).max(4096).optional();
const modelId = z.string().trim().min(1).max(300);
const uuid = z.string().uuid();
const messageSchema = z.object({
  role: z.enum(["user", "assistant", "system"]),
  content: z.string().max(500_000),
}).strict();

export const agentRequestSchema = z.object({
  messages: z.array(messageSchema).min(1).max(500),
  model: modelId.optional(),
  topic: z.string().trim().max(500).optional(),
  folder: optionalPath,
  conversationId: uuid.optional(),
  userMessageId: uuid.optional(),
  assistantMessageId: uuid.optional(),
}).strict().superRefine((value, ctx) => {
  const ids = [value.conversationId, value.userMessageId, value.assistantMessageId].filter(Boolean).length;
  if (ids !== 0 && ids !== 3) ctx.addIssue({ code: "custom", message: "conversationId, userMessageId, and assistantMessageId must be provided together" });
});

export const claudeRequestSchema = z.object({
  prompt: z.string().min(1).max(500_000),
  sessionId: z.string().trim().max(100).optional(),
  cwd: optionalPath,
  permissionMode: z.enum(["default", "acceptEdits", "plan", "bypassPermissions"]).optional(),
  appendSystem: z.string().max(200_000).optional(),
  stream: z.boolean().optional(),
  conversationId: uuid.optional(),
  userMessageId: uuid.optional(),
  assistantMessageId: uuid.optional(),
}).strict().superRefine((value, ctx) => {
  const ids = [value.conversationId, value.userMessageId, value.assistantMessageId].filter(Boolean).length;
  if (ids !== 0 && ids !== 3) ctx.addIssue({ code: "custom", message: "conversation identifiers must be provided together" });
});

export const loginRequestSchema = z.object({ token: z.string().min(1).max(4096) }).strict();
export const routeRequestSchema = z.object({ prompt: z.string().min(1).max(50_000) }).strict();
export const routingRequestSchema = z.object({
  category: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  model: modelId.optional(),
  pin: z.boolean().optional(),
}).strict();
export const imageRequestSchema = z.object({
  prompt: z.string().min(1).max(50_000),
  images: z.array(z.string().min(1).max(5_000)).max(16).optional(),
  aspect: z.string().regex(/^\d{1,3}:\d{1,3}$/).optional(),
}).strict();
export const videoRequestSchema = z.object({ prompt: z.string().min(1).max(50_000) }).strict();
export const mcpPostRequestSchema = z.object({ name: shortText, config: z.unknown() }).strict();
export const mcpPatchRequestSchema = z.object({ name: shortText, disabled: z.boolean() }).strict();
export const settingsRequestSchema = z.object({
  systemPrompts: z.array(z.object({ name: shortText, content: z.string().max(200_000) }).strict()).max(100),
  defaultPromptName: z.string().max(500).optional(),
}).strict();

export function parseRequest<T extends z.ZodType>(schema: T, value: unknown): z.ZodSafeParseResult<z.output<T>> {
  return schema.safeParse(value);
}

export function validationMessage(result: z.ZodSafeParseError<unknown>): string {
  const issue = result.error.issues[0];
  const path = issue?.path.length ? `${issue.path.join(".")}: ` : "";
  return `Invalid request: ${path}${issue?.message ?? "payload rejected"}`;
}

export async function readValidatedJson<T extends z.ZodType>(
  request: Request,
  schema: T,
  options: { maxBytes?: number } = {},
): Promise<{ ok: true; data: z.output<T> } | { ok: false; response: Response }> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (options.maxBytes && declared > options.maxBytes) return { ok: false, response: Response.json({ error: "Request body is too large." }, { status: 413 }) };
  let body: unknown;
  try {
    const text = await request.text();
    if (options.maxBytes && new TextEncoder().encode(text).byteLength > options.maxBytes) return { ok: false, response: Response.json({ error: "Request body is too large." }, { status: 413 }) };
    body = JSON.parse(text);
  }
  catch {
    return { ok: false, response: Response.json({ error: "Invalid JSON request body." }, { status: 400 }) };
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    return { ok: false, response: Response.json({ error: validationMessage(result) }, { status: 400 }) };
  }
  return { ok: true, data: result.data };
}
