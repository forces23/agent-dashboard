import { readFileSync, writeFileSync } from "fs";
import { join } from "path";

// The shared MCP registry every model reads. Standard-schema .mcp.json at the repo
// root: { "mcpServers": { name: { type, url|command, args?, env? } } }. Claude reads
// it natively; the AI-SDK runtime parses the same file.
export const REGISTRY_PATH = join(process.cwd(), ".mcp.json");

// `disabled` keeps a server in the registry but out of every model's tool set —
// turning one off shouldn't mean losing its config.
export type ServerConfig = { type?: string; url?: string; command?: string; args?: string[]; env?: Record<string, string>; disabled?: boolean };

export function readRegistry(): Record<string, ServerConfig> {
  try { return (JSON.parse(readFileSync(REGISTRY_PATH, "utf8")).mcpServers ?? {}) as Record<string, ServerConfig>; }
  catch { return {}; }
}

export function writeRegistry(servers: Record<string, ServerConfig>) {
  writeFileSync(REGISTRY_PATH, JSON.stringify({ mcpServers: servers }, null, 2) + "\n");
}
