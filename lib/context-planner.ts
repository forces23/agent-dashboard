type ContextMessage = { role: "user" | "assistant" | "system" | "summary"; content: string };

export function estimateTokens(text: string): number {
  return text ? Math.ceil(text.length / 4) : 0;
}

export function buildExtractiveSummary(messages: ContextMessage[], maxChars = 12_000): string {
  const header = `[Compacted context — ${messages.length} earlier messages preserved in full history]\n`;
  const lines = messages.map((message) => `${message.role.toUpperCase()}: ${message.content.replace(/\s+/g, " ").trim()}`);
  const combined = header + lines.join("\n");
  if (combined.length <= maxChars) return combined;
  return combined.slice(0, Math.max(0, maxChars - 18)).trimEnd() + "\n[…truncated…]";
}

export function planContext(messages: ContextMessage[], budgetTokens: number, reserveTokens = 8_000) {
  const available = Math.max(1, budgetTokens - reserveTokens);
  const normalized = messages.map((message) => ({ role: message.role === "summary" ? "system" as const : message.role, content: message.content }));
  const total = normalized.reduce((sum, message) => sum + estimateTokens(message.content), 0);
  if (total <= available) return { messages: normalized, estimatedTokens: total, budgetTokens, reserveTokens, omitted: 0 };

  const rawPinned = normalized.filter((message, index) => index === 0 && message.role === "system");
  const pinnedBudget = rawPinned.length ? Math.min(estimateTokens(rawPinned[0].content), Math.floor(available / 2)) : 0;
  const pinned = rawPinned.map((message) => ({ ...message, content: message.content.slice(0, pinnedBudget * 4) }));
  let used = pinned.reduce((sum, message) => sum + estimateTokens(message.content), 0);
  const recent: typeof normalized = [];
  for (let i = normalized.length - 1; i >= pinned.length; i--) {
    const cost = estimateTokens(normalized[i].content);
    if (used + cost > available) {
      if (i === normalized.length - 1 && used < available) {
        recent.unshift({ ...normalized[i], content: normalized[i].content.slice(0, (available - used) * 4) });
        used = available;
      }
      continue;
    }
    recent.unshift(normalized[i]); used += cost;
  }
  return { messages: [...pinned, ...recent], estimatedTokens: used, budgetTokens, reserveTokens, omitted: normalized.length - pinned.length - recent.length };
}
