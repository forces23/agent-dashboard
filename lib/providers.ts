import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createAnthropic } from "@ai-sdk/anthropic";
import { isLocal, localModelName } from "./local";

// Direct Anthropic API (api.anthropic.com) via ANTHROPIC_API_KEY. Selected by an
// "anthropic-direct/<model>" id — distinct from OpenRouter's "anthropic/<slug>".
const anthropic = createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY ?? "" });
const ANTHROPIC_PREFIX = "anthropic-direct/";

// One OpenAI-compatible provider per backend keeps things simple and avoids
// provider version drift. OpenRouter and Ollama both speak the OpenAI wire format.
const openrouter = createOpenAICompatible({
  name: "openrouter",
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY ?? "",
});

const OLLAMA = (process.env.LOCAL_AI_BASE_URL ?? process.env.OLLAMA_BASE_URL ?? "http://localhost:11434").replace(/\/$/, "");
const ollama = createOpenAICompatible({ name: "ollama", baseURL: `${OLLAMA}/v1`, apiKey: "ollama" });

// Resolve a workspace model id to an AI-SDK LanguageModel.
export function resolveModel(id: string) {
  if (id.startsWith(ANTHROPIC_PREFIX)) return anthropic(id.slice(ANTHROPIC_PREFIX.length));
  return isLocal(id) ? ollama(localModelName(id)) : openrouter(id);
}
