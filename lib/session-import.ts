import type { ConversationMessage, ConversationSession, ConversationTarget, MessageRole, MessageStatus } from "./conversation-contracts";

type LegacyMessage = {
  role: MessageRole;
  content: string;
  status?: MessageStatus;
  sources?: { title: string; url: string }[];
  images?: string[];
  model?: string;
  category?: string;
};
type LegacySession = {
  id: string;
  title: string;
  target: ConversationTarget;
  messages: LegacyMessage[];
  claudeSessionId?: string;
  folder?: string;
  permissionMode?: string;
  compactContext?: string;
};

function hashes(value: string): number[] {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < value.length; i++) {
    const k = value.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  return [h1, h2, h3, h4].map((h) => (h ^ (h >>> 16)) >>> 0);
}
function deterministicUuid(value: string): string {
  const hex = hashes(value).map((n) => n.toString(16).padStart(8, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function legacySessionsToBundle(legacy: LegacySession[], now = new Date().toISOString()) {
  const sessions: Omit<ConversationSession, "messages">[] = legacy.map((session) => ({
    id: session.id, title: session.title || "New session", target: session.target,
    ...(session.folder ? { folder: session.folder } : {}),
    ...(session.permissionMode ? { permissionMode: session.permissionMode } : {}),
    ...(session.claudeSessionId ? { claudeSessionId: session.claudeSessionId } : {}),
    ...(session.compactContext ? { compactContext: session.compactContext } : {}),
    contextBudgetTokens: 64_000, createdAt: now, updatedAt: now,
  }));
  const messages: ConversationMessage[] = legacy.flatMap((session) => session.messages.map((message, ordinal) => ({
    id: deterministicUuid(`${session.id}\0${ordinal}\0${message.role}\0${message.content}`),
    sessionId: session.id, ordinal, role: message.role, content: message.content,
    ...(message.status ? { status: message.status as MessageStatus } : {}),
    ...(message.sources ? { sources: message.sources } : {}),
    ...(message.images ? { images: message.images } : {}),
    ...(message.model ? { model: message.model } : {}),
    ...(message.category ? { category: message.category } : {}),
    createdAt: now,
  })));
  return { version: 1 as const, exportedAt: now, sessions, messages };
}
