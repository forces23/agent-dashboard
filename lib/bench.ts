import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { readPrices, refreshPrices, type ModelInfo } from "./pricing";
import { readUsage } from "./costlog";

// The Golden bench: model selection from OpenRouter alone. It serves everything
// needed — Artificial Analysis scores (intelligence / coding / agentic) attached to
// its own slugs, design-arena elo, price, context, tool support, a reasons-by-default
// flag, AND ranked per-category lists of what people actually use. One key, one API,
// no name matching. (We used to call artificialanalysis.ai directly; that needed a
// second key and only 146 of 595 of its models could be matched to a slug.)

const CATEGORY_URL = "https://openrouter.ai/api/v1/models?category=";
const CACHE = join(process.cwd(), "data", "bench-cache.json");
const CHANGES = join(process.cwd(), "data", "routing-changes.jsonl");
const ROUTING = join(process.cwd(), "config", "routing.yaml");

// OpenRouter's fixed category vocabulary — verified live. Anything else returns 0.
export const USAGE_CATEGORIES = [
  "programming", "technology", "science", "academia", "finance",
  "legal", "marketing", "translation", "health", "trivia", "roleplay",
] as const;

// A swap needs a real margin or the table flips back and forth every 8 hours.
const MIN_GAIN = 0.02;

// What a category optimises for. `agentic` is the honest default for this app:
// every surface is tool-driven, and a model that can't drive tools is useless here
// however clever it looks on a reasoning benchmark.
export type Goal = "agentic" | "smartest" | "coding" | "value" | "cheapest";

// slug -> the usage categories it ranks in, and how high (0 = top of that list).
export type UsageRanks = Record<string, { category: string; rank: number }[]>;

// --- 8-hour slot, aligned to local midnight: 00:00 / 08:00 / 16:00 ---------
export function slotKey(d = new Date()): string {
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return `${day}:${Math.floor(d.getHours() / 8)}`;
}

type Cache = { slot: string; at: string; usage: UsageRanks };

function readCache(): Cache | null {
  try { return JSON.parse(readFileSync(CACHE, "utf8")) as Cache; } catch { return null; }
}

// Which models real people actually reach for, per task. This is revealed
// preference rather than a benchmark — much harder to fool. A model that returns
// empty strings does not stay in people's coding workflows.
async function fetchUsageRanks(): Promise<UsageRanks> {
  const out: UsageRanks = {};
  for (const category of USAGE_CATEGORIES) {
    try {
      const res = await fetch(CATEGORY_URL + category, {
        headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY ?? ""}` },
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) continue;
      const rows = ((await res.json()) as { data?: { id: string }[] }).data ?? [];
      rows.forEach((m, rank) => { (out[m.id] ??= []).push({ category, rank }); });
    } catch { /* one dead category must not sink the refresh */ }
  }
  return out;
}

// Cached per 8-hour slot: ~12 OpenRouter calls per refresh, 3 refreshes a day.
export async function loadUsage(force = false): Promise<{ usage: UsageRanks; at: string; fetched: boolean }> {
  const slot = slotKey();
  const cached = readCache();
  if (!force && cached?.slot === slot) return { usage: cached.usage, at: cached.at, fetched: false };
  try {
    await refreshPrices();                       // scores + prices ride along on /models
    const usage = await fetchUsageRanks();
    const next: Cache = { slot, at: new Date().toISOString(), usage };
    try { mkdirSync(dirname(CACHE), { recursive: true }); writeFileSync(CACHE, JSON.stringify(next)); } catch { /* derived */ }
    return { usage, at: next.at, fetched: true };
  } catch {
    if (cached) return { usage: cached.usage, at: cached.at, fetched: false };
    return { usage: {}, at: "", fetched: false };
  }
}

// --- routing.yaml, edited surgically ---------------------------------------
// yaml.stringify would strip every comment in that file; the price notes and the
// escalation-ladder explanation are the most useful thing in it.
export function readRoutingRaw(): string {
  try { return readFileSync(ROUTING, "utf8"); } catch { return ""; }
}

export type CategorySpec = {
  category: string; model: string; pinned: boolean; internal: boolean;
  goal?: Goal;
  usedFor?: string;      // must appear in this OpenRouter usage category
  noReasoning?: boolean; // exclude reason-by-default models (latency-sensitive work)
  minIndex?: number; maxPrice?: number; minContext?: number;
};

export function routingCategories(raw = readRoutingRaw()): CategorySpec[] {
  const out: CategorySpec[] = [];
  const re = /^ {2}([a-z][a-z0-9-]*):\s*$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const start = m.index + m[0].length;
    const rest = raw.slice(start, start + 600);
    const block = rest.split(/\n {2}[a-z]/)[0];       // until the next category
    const model = block.match(/^\s{4}model:\s*"([^"]+)"/m)?.[1];
    if (!model) continue;
    const num = (k: string) => { const v = block.match(new RegExp(`^\\s{4}${k}:\\s*([0-9.]+)`, "m"))?.[1]; return v ? Number(v) : undefined; };
    out.push({
      category: m[1], model,
      pinned: /^\s{4}pin:\s*true/m.test(block),
      internal: /^\s{4}internal:\s*true/m.test(block),
      goal: block.match(/^\s{4}goal:\s*([a-z]+)/m)?.[1] as Goal | undefined,
      usedFor: block.match(/^\s{4}usedFor:\s*([a-z]+)/m)?.[1],
      noReasoning: /^\s{4}noReasoning:\s*true/m.test(block),
      minIndex: num("minIndex"), maxPrice: num("maxPrice"), minContext: num("minContext"),
    });
  }
  return out;
}

export function setCategoryModel(category: string, slug: string, comment?: string): boolean {
  const raw = readRoutingRaw();
  const head = new RegExp(`^ {2}${category}:\\s*$`, "m").exec(raw);
  if (!head) return false;
  const from = head.index + head[0].length;
  // Capture the whole line including any trailing comment: the old comment
  // describes the OLD model's price, so leaving it would turn it into a lie.
  const line = /^\s{4}model:\s*"[^"]+".*$/m.exec(raw.slice(from));
  if (!line) return false;
  const at = from + line.index;
  const replacement = `    model: "${slug}"${comment ? `   # ${comment}` : ""}`;
  writeFileSync(ROUTING, raw.slice(0, at) + replacement + raw.slice(at + line[0].length));
  return true;
}

// Pin = "I chose this one, leave it alone"; unpinned = "grader, you decide".
// Same surgical-edit rule as setCategoryModel: never re-serialise the YAML, or
// every comment in the file is lost.
export function setCategoryPin(category: string, pinned: boolean): boolean {
  const raw = readRoutingRaw();
  const head = new RegExp(`^ {2}${category}:\\s*$`, "m").exec(raw);
  if (!head) return false;
  const from = head.index + head[0].length;
  const block = raw.slice(from).split(/\n {2}[a-z]/)[0];
  const existing = /^\s{4}pin:\s*(true|false).*$/m.exec(block);

  if (pinned && !existing) {
    // Insert right after the model line so the block stays readable.
    const model = /^\s{4}model:\s*"[^"]+".*$/m.exec(block);
    if (!model) return false;
    const at = from + model.index + model[0].length;
    writeFileSync(ROUTING, `${raw.slice(0, at)}\n    pin: true                                # chosen by hand in Settings${raw.slice(at)}`);
    return true;
  }
  if (!pinned && existing) {
    const at = from + existing.index;
    // Drop the whole line, including its newline.
    writeFileSync(ROUTING, raw.slice(0, at).replace(/\n$/, "") + raw.slice(at + existing[0].length));
    return true;
  }
  return true;   // already in the requested state
}

export type Change = { ts: string; category: string; from: string; to: string; indexDelta: number | null; priceDelta: number };

function logChange(c: Change) {
  try { mkdirSync(dirname(CHANGES), { recursive: true }); appendFileSync(CHANGES, JSON.stringify(c) + "\n"); } catch { /* ok */ }
}

export function recentChanges(limit = 20): Change[] {
  try {
    return readFileSync(CHANGES, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Change).reverse().slice(0, limit);
  } catch { return []; }
}

// --- the join + the swap ----------------------------------------------------

const perM = (n: number) => n * 1_000_000;

export type Row = {
  category: string;
  model: string;
  pinned: boolean;
  alive: boolean;                     // still listed on OpenRouter
  tools: boolean;
  index: number | null;               // the score for this category's goal
  priceIn: number; priceOut: number;  // $ per Mtok
  calls: number; spend: number;       // from our own usage log
  goal?: Goal;                        // what this category optimises for
  why?: string;                       // why the resolver chose this model
  usedFor: string[];                  // OpenRouter usage categories it ranks in
};

// Score a candidate on the category's own metric. Higher is always better.
function goalScore(goal: Goal, m: ModelInfo): number | null {
  const price = (m.prompt + m.completion) * 1e6;
  switch (goal) {
    case "agentic":  return m.agentic;
    case "smartest": return m.intelligence;
    case "coding":   return m.coding ?? m.intelligence;
    case "value":    return m.intelligence != null && price > 0 ? m.intelligence / price : null;
    case "cheapest": return price > 0 ? 1 / price : null;
  }
}

export type Pick = { slug: string; score: number; why: string };

// Does the model currently in use still satisfy its own category's rules? Filtering
// candidates isn't enough — without this, a model that violates a constraint stays
// forever simply because nothing beat it by the margin. (Observed: `quick` kept a
// reason-by-default model that returns empty content, under `noReasoning: true`.)
export function violatesSpec(spec: CategorySpec, m: ModelInfo | undefined, usage: UsageRanks, slug: string): string | null {
  if (!m) return "not listed on OpenRouter";
  if (!m.tools) return "no tool support";
  if (spec.noReasoning && m.reasonsByDefault) return "reasons by default (returns empty content on short answers)";
  if (spec.usedFor && !(usage[slug] ?? []).some((u) => u.category === spec.usedFor)) return `not used for ${spec.usedFor}`;
  if (spec.minIndex != null && (m.intelligence ?? 0) < spec.minIndex) return `below minIndex ${spec.minIndex}`;
  if (spec.maxPrice != null && (m.prompt + m.completion) * 1e6 > spec.maxPrice) return `over maxPrice $${spec.maxPrice}`;
  if (spec.minContext != null && m.context < spec.minContext) return `context below ${spec.minContext}`;
  return null;
}

// Given a category's goal and constraints, find the best model OpenRouter's own
// data can justify. Guards are absolute: no tool support, missing from a required
// usage category, or excluded by a constraint means never a candidate.
export function pickForGoal(spec: CategorySpec, models: Record<string, ModelInfo>, usage: UsageRanks): Pick | null {
  if (!spec.goal) return null;
  let best: Pick | null = null;

  for (const [slug, m] of Object.entries(models)) {
    if (!m.tools) continue;                                              // tool-driven runtime
    if (spec.usedFor && !(usage[slug] ?? []).some((u) => u.category === spec.usedFor)) continue;
    if (spec.noReasoning && m.reasonsByDefault) continue;                // empty content at small budgets
    if (spec.minIndex != null && (m.intelligence ?? 0) < spec.minIndex) continue;
    if (spec.maxPrice != null && (m.prompt + m.completion) * 1e6 > spec.maxPrice) continue;
    if (spec.minContext != null && m.context < spec.minContext) continue;

    const score = goalScore(spec.goal, m);
    if (score == null) continue;
    if (!best || score > best.score) {
      const rank = (usage[slug] ?? []).find((u) => u.category === spec.usedFor)?.rank;
      const used = rank != null ? `, #${rank + 1} in ${spec.usedFor}` : "";
      const price = ((m.prompt + m.completion) * 1e6).toFixed(2);
      const why =
        spec.goal === "agentic"  ? `best agentic score (${m.agentic?.toFixed(1)}${used})` :
        spec.goal === "coding"   ? `best coding score (${(m.coding ?? m.intelligence)?.toFixed(1)}${used})` :
        spec.goal === "smartest" ? `highest intelligence (${m.intelligence?.toFixed(1)}${used})` :
        spec.goal === "value"    ? `best intelligence per dollar (${m.intelligence?.toFixed(1)} at $${price}/Mtok${used})` :
                                   `cheapest that qualifies ($${price}/Mtok${used})`;
      best = { slug, score, why };
    }
  }
  return best;
}

export type Ranked = {
  slug: string; name: string;
  index: number | null; coding: number | null; agentic: number | null;
  priceIn: number; priceOut: number; context: number;
  usedFor: string[];
};

// Every model worth offering in the picker, best first: scored ones lead (by
// agentic ability, which is what this app actually needs), then the rest so the
// search box can still find them.
export async function rankedModels(): Promise<Ranked[]> {
  const { usage } = await loadUsage(false);
  const models = readPrices().models;

  const scored: Ranked[] = [];
  const rest: Ranked[] = [];
  for (const [slug, m] of Object.entries(models)) {
    if (!m.tools) continue;
    const row: Ranked = {
      slug, name: m.name,
      index: m.intelligence, coding: m.coding, agentic: m.agentic,
      priceIn: perM(m.prompt), priceOut: perM(m.completion), context: m.context,
      usedFor: (usage[slug] ?? []).map((u) => u.category),
    };
    ((m.agentic ?? m.intelligence) != null ? scored : rest).push(row);
  }
  scored.sort((a, b) => ((b.agentic ?? b.index ?? 0) - (a.agentic ?? a.index ?? 0)));
  rest.sort((a, b) => a.slug.localeCompare(b.slug));
  return [...scored, ...rest];
}

export async function benchReport(force = false) {
  const { usage, at, fetched } = await loadUsage(force);
  const models = readPrices().models;
  const log = readUsage();

  const rows: Row[] = [];
  const applied: Change[] = [];

  for (const spec of routingCategories()) {
    const { category, model, pinned } = spec;
    const info = models[model];
    const used = log.filter((u) => u.model === model);

    const row: Row = {
      category, model, pinned, goal: spec.goal,
      alive: !!info || model.startsWith("ollama/"),
      tools: info?.tools ?? false,
      index: info ? (spec.goal === "coding" ? info.coding ?? info.intelligence : spec.goal === "agentic" ? info.agentic ?? info.intelligence : info.intelligence) : null,
      priceIn: info ? perM(info.prompt) : 0,
      priceOut: info ? perM(info.completion) : 0,
      calls: used.length,
      spend: used.reduce((s, u) => s + (u.costUsd || 0), 0),
      usedFor: (usage[model] ?? []).map((u) => u.category),
    };

    if (!pinned && spec.goal) {
      const pick = pickForGoal(spec, models, usage);
      const broken = violatesSpec(spec, info, usage, model);
      const currentScore = broken ? null : info ? goalScore(spec.goal, info) : null;
      row.why = broken ? `replacing: ${broken}` : pick?.why;
      // A broken incumbent is replaced immediately; otherwise a real margin is required.
      if (pick && pick.slug !== model && (broken != null || currentScore == null || pick.score > currentScore * (1 + MIN_GAIN))) {
        const next = models[pick.slug];
        const note = `${spec.goal}: ${pick.why} · auto ${new Date().toISOString().slice(0, 10)}`;
        if (next && setCategoryModel(category, pick.slug, note)) {
          const change: Change = {
            ts: new Date().toISOString(), category, from: model, to: pick.slug,
            indexDelta: info?.intelligence != null && next.intelligence != null
              ? Number((next.intelligence - info.intelligence).toFixed(1)) : null,
            priceDelta: info ? Number((perM(next.prompt + next.completion) - perM(info.prompt + info.completion)).toFixed(2)) : 0,
          };
          logChange(change);
          applied.push(change);
          Object.assign(row, {
            model: pick.slug, why: pick.why,
            index: spec.goal === "coding" ? next.coding ?? next.intelligence : spec.goal === "agentic" ? next.agentic ?? next.intelligence : next.intelligence,
            priceIn: perM(next.prompt), priceOut: perM(next.completion),
            usedFor: (usage[pick.slug] ?? []).map((u) => u.category),
          });
        }
      }
    }
    rows.push(row);
  }

  const models_ = Object.values(models);
  return {
    rows, applied, changes: recentChanges(),
    gradedAt: at, fetched,
    graded: models_.filter((m) => m.intelligence != null).length,
    ranked: Object.keys(usage).length,
    hasKey: true,                       // OpenRouter key only — no second provider
    pricedAt: readPrices().at,
  };
}
