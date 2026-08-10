import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { z } from "zod";

// The shared MCP registry every model reads. Standard-schema .mcp.json at the repo
// root: { "mcpServers": { name: { type, url|command, args?, env? } } }. Claude reads
// it natively; the AI-SDK runtime parses the same file.
export const REGISTRY_PATH = join(process.cwd(), ".mcp.json");

// `disabled` keeps a server in the registry but out of every model's tool set —
// turning one off shouldn't mean losing its config.
export type ServerConfig = { type?: string; url?: string; command?: string; args?: string[]; env?: Record<string, string>; disabled?: boolean };

export type PublicServer = {
  name: string;
  target: string;
  status: string;
  connected: boolean;
  source: "registry";
  disabled: boolean;
};

const httpUrl = z.string().url().refine((value) => {
  const protocol = new URL(value).protocol;
  return protocol === "http:" || protocol === "https:";
}, "MCP URL must use http or https");
const envKey = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/);
const common = { disabled: z.boolean().optional() };
const serverSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("http"), url: httpUrl, ...common }).strict(),
  z.object({ type: z.literal("sse"), url: httpUrl, ...common }).strict(),
  z.object({
    type: z.literal("stdio"),
    command: z.string().trim().min(1).max(500),
    args: z.array(z.string().max(2_000)).max(100).optional(),
    env: z.record(envKey, z.string().max(20_000)).optional(),
    ...common,
  }).strict(),
]);

export function validServerName(name: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(name);
}

export function parseServerConfig(value: unknown): ServerConfig {
  return serverSchema.parse(value);
}

export function redactMcpTarget(target: string): string {
  if (!/^https?:\/\//i.test(target)) return target;
  try {
    const url = new URL(target);
    return url.origin;
  } catch {
    return "configured URL";
  }
}

function publicTarget(config: ServerConfig): string {
  return redactMcpTarget(config.url ?? config.command ?? "");
}

// Public API shape deliberately excludes the raw config: stdio configs may contain secrets in `env`.
export function publicServer(name: string, config: ServerConfig): PublicServer {
  return {
    name,
    target: publicTarget(config),
    status: config.disabled ? "disabled" : "configured",
    connected: !config.disabled,
    source: "registry",
    disabled: !!config.disabled,
  };
}

export function readRegistry(): Record<string, ServerConfig> {
  try { return (JSON.parse(readFileSync(REGISTRY_PATH, "utf8")).mcpServers ?? {}) as Record<string, ServerConfig>; }
  catch { return {}; }
}

export function writeRegistry(servers: Record<string, ServerConfig>) {
  writeFileSync(REGISTRY_PATH, JSON.stringify({ mcpServers: servers }, null, 2) + "\n");
}
