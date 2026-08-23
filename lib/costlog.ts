import { appendFileSync, readFileSync } from "fs";
import { join } from "path";
import { costOf } from "./pricing";

const LOG = join(process.cwd(), "data", "usage.jsonl");

export type UsageEntry = {
  ts: string; model: string; category: string;
  promptTokens: number; completionTokens: number; costUsd: number;
  kind?: string; // grounding calls only: "search" | "fetch" | "feed"
  sessionId?: string;
  runId?: string;
  costSource?: "measured" | "estimated";
};

// The AI-SDK chat path can't report cost, so those rows log costUsd: 0. Rather
// than leaving spend understated, recompute from the tokens we DID log against the
// cached OpenRouter price table. Applied on read so history is corrected too.
function withCost(e: UsageEntry): UsageEntry {
  if (e.costUsd > 0) return e;
  const c = costOf(e.model, e.promptTokens || 0, e.completionTokens || 0);
  return c > 0 ? { ...e, costUsd: c, costSource: "estimated" } : e;
}

export function logUsage(e: UsageEntry) {
  appendFileSync(LOG, JSON.stringify(e) + "\n");
}

// Grounding calls are metered by *count*, not dollars — free tiers have a call
// quota and the AI-SDK path can't compute cost anyway. Logged to the same jsonl
// so /metrics has one timeline.
export function logSearch(provider: string, kind: "search" | "fetch" | "feed", attribution?: { sessionId?: string; runId?: string }) {
  logUsage({ ts: new Date().toISOString(), model: `search:${provider}`, category: "search", promptTokens: 0, completionTokens: 0, costUsd: 0, kind, ...attribution });
}

export function searchesToday(): number {
  const day = new Date().toISOString().slice(0, 10);
  return readUsage().filter((e) => e.category === "search" && e.ts.startsWith(day)).length;
}

export function searchOverLimit(): boolean {
  return searchesToday() >= Number(process.env.SEARCH_DAILY_LIMIT ?? 100);
}

export function monthlySpend(): number {
  const month = new Date().toISOString().slice(0, 7);
  try {
    return readFileSync(LOG, "utf8")
      .split("\n").filter(Boolean)
      .map((l) => JSON.parse(l) as UsageEntry)
      .filter((e) => e.ts.startsWith(month))
      .reduce((sum, e) => sum + (withCost(e).costUsd || 0), 0);
  } catch { return 0; }
}

export function overLimit(): boolean {
  const limit = Number(process.env.MONTHLY_SPEND_LIMIT ?? Infinity);
  return monthlySpend() >= limit;
}

export function readUsage(): UsageEntry[] {
  try {
    return readFileSync(LOG, "utf8").split("\n").filter(Boolean).map((l) => withCost(JSON.parse(l) as UsageEntry));
  } catch { return []; }
}

export function aggregateSessionUsage(entries: UsageEntry[], sessionId: string) {
  const scoped = entries.filter((entry) => entry.sessionId === sessionId);
  const costUsd = scoped.reduce((sum, entry) => sum + (entry.costUsd || 0), 0);
  const kinds = new Set(scoped.filter((entry) => entry.costUsd > 0).map((entry) => entry.costSource ?? "measured"));
  return {
    calls: scoped.length,
    promptTokens: scoped.reduce((sum, entry) => sum + (entry.promptTokens || 0), 0),
    completionTokens: scoped.reduce((sum, entry) => sum + (entry.completionTokens || 0), 0),
    costUsd,
    costKind: costUsd === 0 ? "unavailable" as const : kinds.size === 1 ? [...kinds][0] : "mixed" as const,
    byModel: [...new Set(scoped.map((entry) => entry.model))],
  };
}

export function sessionUsage(sessionId: string) {
  return aggregateSessionUsage(readUsage(), sessionId);
}

type Agg = { calls: number; cost: number; prompt: number; completion: number };
type Group = { name: string; calls: number; cost: number; tokens: number };

// Aggregated metrics for the Console → Metrics page.
export function usageMetrics() {
  const all = readUsage();
  const month = new Date().toISOString().slice(0, 7);
  const inMonth = all.filter((e) => e.ts.startsWith(month));

  const agg = (arr: UsageEntry[]): Agg => arr.reduce(
    (a, e) => ({ calls: a.calls + 1, cost: a.cost + (e.costUsd || 0), prompt: a.prompt + (e.promptTokens || 0), completion: a.completion + (e.completionTokens || 0) }),
    { calls: 0, cost: 0, prompt: 0, completion: 0 },
  );
  const groupBy = (arr: UsageEntry[], key: "model" | "category"): Group[] => {
    const m: Record<string, Group> = {};
    for (const e of arr) {
      const k = (e[key] as string) || "?";
      (m[k] ??= { name: k, calls: 0, cost: 0, tokens: 0 });
      m[k].calls++; m[k].cost += e.costUsd || 0; m[k].tokens += (e.promptTokens || 0) + (e.completionTokens || 0);
    }
    return Object.values(m).sort((a, b) => b.cost - a.cost || b.calls - a.calls);
  };

  return {
    month,
    limitUsd: Number(process.env.MONTHLY_SPEND_LIMIT ?? 0),
    monthly: agg(inMonth),
    allTime: agg(all),
    byModel: groupBy(inMonth, "model"),
    byCategory: groupBy(inMonth, "category"),
    lastTs: all.at(-1)?.ts ?? null,
    // Grounding quota: free search tiers cap calls, so the count is what matters.
    search: {
      today: searchesToday(),
      dailyLimit: Number(process.env.SEARCH_DAILY_LIMIT ?? 100),
      month: inMonth.filter((e) => e.category === "search").length,
    },
  };
}
