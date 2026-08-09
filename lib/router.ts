import { readFileSync } from "fs";
import { join } from "path";
import { parse } from "yaml";

type Category = { model?: string; tool?: string; note?: string };
type RoutingConfig = { default: string; categories: Record<string, Category>; escalation: string[] };

export function loadRouting(): RoutingConfig {
  const raw = readFileSync(join(process.cwd(), "config", "routing.yaml"), "utf8");
  return parse(raw) as RoutingConfig;
}

// Tier 1: explicit category -> backend
export function resolve(category?: string): Category & { category: string } {
  const cfg = loadRouting();
  const key = category && cfg.categories[category] ? category : cfg.default;
  return { category: key, ...cfg.categories[key] };
}

// Escalation: given a category, return the next category up the ladder, or
// null if it's not on the ladder or already at the top. /api/chat uses this to
// re-run failed jobs one rung up — the main cost control (cheap model first).
export function escalate(category: string): string | null {
  const cfg = loadRouting();
  const i = cfg.escalation.indexOf(category);
  if (i === -1 || i >= cfg.escalation.length - 1) return null;
  return cfg.escalation[i + 1];
}

// Tier 2: LLM-as-router. A cheap model classifies the prompt into a category.
export async function classify(prompt: string): Promise<string> {
  const cfg = loadRouting();
  const cats = Object.keys(cfg.categories).join(", ");
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: cfg.categories["bulk"]?.model ?? cfg.categories[cfg.default].model,
      max_tokens: 10,
      messages: [
        { role: "system", content: `Classify the user's request into exactly one of: ${cats}. Reply with only the category name.` },
        { role: "user", content: prompt.slice(0, 2000) },
      ],
    }),
  });
  const data = await res.json();
  const answer: string = data?.choices?.[0]?.message?.content?.trim().toLowerCase() ?? "";
  return cfg.categories[answer] ? answer : cfg.default;
}
