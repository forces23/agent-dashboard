// Local, OpenAI-compatible chat. Ollama, LM Studio, and llama.cpp all expose
// POST /v1/chat/completions, so one client covers them. No API key — this stays
// on your LAN and is free, which is why it logs $0 cost. A routed model is
// treated as local when its slug is prefixed `ollama/` or `local/`; the prefix
// is stripped before the call (Ollama wants the bare name, e.g. qwen2.5-coder:14b).
const BASE = (process.env.LOCAL_AI_BASE_URL ?? process.env.OLLAMA_BASE_URL ?? "http://localhost:11434").replace(/\/$/, "");

export function isLocal(model: string): boolean {
  return model.startsWith("ollama/") || model.startsWith("local/");
}

export function localModelName(model: string): string {
  return model.replace(/^(ollama|local)\//, "");
}

export async function localChat(model: string, messages: unknown[], stream = false) {
  return fetch(`${BASE}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: localModelName(model), messages, stream }),
  });
}
