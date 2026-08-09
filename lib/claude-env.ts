// The `claude` CLI prefers ANTHROPIC_API_KEY over your claude.ai login when it's
// set — which bills per-token AND disables claude.ai connectors (e.g. Google
// Drive). We spawn claude for the *subscription*, so strip the key to force the
// subscription login. (The AI-SDK runtime that DOES want the API key doesn't use
// this — it talks to OpenRouter/Ollama, not the claude CLI.)
export function claudeEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  return env;
}
