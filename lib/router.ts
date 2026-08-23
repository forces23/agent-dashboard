import { readFileSync } from "fs";
import { join } from "path";
import { parse } from "yaml";
import { combinedAbortSignal, timeoutMs } from "./runtime-control";

type Category = { model?: string; note?: string; goal?: string; pin?: boolean; internal?: boolean };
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
// null if it is not on the ladder or already at the top. /api/agent uses this
// only before meaningful output or tool execution, avoiding duplicate effects.
export function escalate(category: string): string | null {
  const cfg = loadRouting();
  const i = cfg.escalation.indexOf(category);
  if (i === -1 || i >= cfg.escalation.length - 1) return null;
  return cfg.escalation[i + 1];
}

// Tier 2: LLM-as-router. A cheap model classifies the prompt into a category.
export async function classify(prompt: string, signal?: AbortSignal): Promise<string> {
  const cfg = loadRouting();
  // Only user-facing categories; the pinned classifier is an internal role.
  const choices = Object.entries(cfg.categories).filter(([, c]) => !c?.internal);
  // Give the classifier each category's note. Picking between labelled intents is
  // a far easier job than picking between bare names.
  const menu = choices.map(([name, c]) => `- ${name}: ${c?.note ?? name}`).join("\n");
  const classifierSignal = combinedAbortSignal(signal, timeoutMs(process.env.AGENT_CLASSIFIER_TIMEOUT_MS, 15_000));
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      // A dedicated PINNED model does the classifying. It can't be the default
      // category's model: auto-swap can point that at a reasoning model, which
      // burns the token budget on thought and returns empty content — every
      // request then silently falls back to the default category.
      model: cfg.categories["classifier"]?.model ?? cfg.categories[cfg.default]?.model,
      max_tokens: 16,
      messages: [
        { role: "system", content: `Route the user's request to exactly one category:\n${menu}\n\nReply with only the category name.` },
        { role: "user", content: prompt.slice(0, 2000) },
      ],
    }),
    signal: classifierSignal,
  });
  const data = await res.json();
  const answer: string = data?.choices?.[0]?.message?.content?.trim().toLowerCase() ?? "";
  return cfg.categories[answer] ? answer : cfg.default;
}
