import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";

// Live OpenRouter price/capability table, cached to disk. Two jobs:
//   1. turn logged tokens into real dollars — the AI-SDK chat path reports no
//      cost, so every chat row lands as costUsd: 0 without this;
//   2. tell lib/bench.ts which models exist and which can call tools.
// Deliberately does NOT import lib/search.ts — that would be a cycle through
// costlog, and this URL is fixed so the SSRF guard buys nothing.

const FILE = join(process.cwd(), "data", "prices.json");
const URL_MODELS = "https://openrouter.ai/api/v1/models";

export type ModelInfo = {
  name: string;
  prompt: number;      // $ per token
  completion: number;  // $ per token
  context: number;
  tools: boolean;      // supports tool-calling — the runtime is useless without it
  // OpenRouter serves Artificial Analysis scores itself, already keyed to its own
  // slug — so there's no second API key and no fuzzy name matching to get wrong.
  intelligence: number | null;
  coding: number | null;
  agentic: number | null;      // tool-use ability: the one that matters most here
  arenaElo: number | null;     // design_arena, averaged across its categories
  reasonsByDefault: boolean;   // burns the token budget thinking; empty content at small budgets
};
type Table = { at: string; models: Record<string, ModelInfo> };

let mem: Table | null = null;

export function readPrices(): Table {
  if (mem) return mem;
  try { mem = JSON.parse(readFileSync(FILE, "utf8")) as Table; return mem; }
  catch { return { at: "", models: {} }; }
}

export async function refreshPrices(): Promise<Table> {
  const res = await fetch(URL_MODELS, {
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY ?? ""}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`OpenRouter /models returned ${res.status}`);
  const data = await res.json() as {
    data: {
      id: string; name?: string; context_length?: number;
      pricing?: Record<string, string>; supported_parameters?: string[];
      reasoning?: { default_enabled?: boolean };
      benchmarks?: {
        artificial_analysis?: { intelligence_index?: number; coding_index?: number; agentic_index?: number };
        design_arena?: { elo?: number }[];
      };
    }[];
  };
  const models: Record<string, ModelInfo> = {};
  for (const m of data.data) {
    const aa = m.benchmarks?.artificial_analysis ?? {};
    const arena = (m.benchmarks?.design_arena ?? []).map((a) => a.elo).filter((e): e is number => typeof e === "number");
    models[m.id] = {
      name: m.name ?? m.id,
      prompt: Number(m.pricing?.prompt ?? 0),
      completion: Number(m.pricing?.completion ?? 0),
      context: m.context_length ?? 0,
      tools: (m.supported_parameters ?? []).includes("tools"),
      intelligence: aa.intelligence_index ?? null,
      coding: aa.coding_index ?? null,
      agentic: aa.agentic_index ?? null,
      arenaElo: arena.length ? Math.round(arena.reduce((x, y) => x + y, 0) / arena.length) : null,
      reasonsByDefault: m.reasoning?.default_enabled === true,
    };
  }
  const table: Table = { at: new Date().toISOString(), models };
  mem = table;
  try { mkdirSync(dirname(FILE), { recursive: true }); writeFileSync(FILE, JSON.stringify(table)); } catch { /* derived cache */ }
  return table;
}

export function priceOf(slug: string): ModelInfo | null {
  return readPrices().models[slug] ?? null;
}

// What a logged call actually cost. Local (ollama/) models are free; anything we
// have no price for returns 0 rather than a guess.
export function costOf(model: string, promptTokens: number, completionTokens: number): number {
  if (model.startsWith("ollama/") || model.startsWith("search:")) return 0;
  const p = priceOf(model.replace(/^anthropic-direct\//, "anthropic/"));
  if (!p) return 0;
  return promptTokens * p.prompt + completionTokens * p.completion;
}
