import { readFileSync, writeFileSync } from "fs";
import { join } from "path";

// App-level settings (system prompts, etc.) — one shared JSON, read by the agent
// runtime so a chosen system prompt applies across models.
export const SETTINGS_PATH = join(process.cwd(), "config", "settings.json");

export type SysPrompt = { name: string; content: string };
export type AppSettings = { systemPrompts: SysPrompt[]; defaultPromptName?: string };

export function readSettings(): AppSettings {
  try {
    const s = JSON.parse(readFileSync(SETTINGS_PATH, "utf8"));
    return { systemPrompts: s.systemPrompts ?? [], defaultPromptName: s.defaultPromptName };
  } catch { return { systemPrompts: [] }; }
}

export function writeSettings(s: AppSettings) {
  writeFileSync(SETTINGS_PATH, JSON.stringify(s, null, 2) + "\n");
}

export function defaultSystemPrompt(): string | undefined {
  const s = readSettings();
  return s.systemPrompts.find((p) => p.name === s.defaultPromptName)?.content;
}
