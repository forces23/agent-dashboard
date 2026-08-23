import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { homedir } from "os";
import { tool, jsonSchema, generateText, type ToolSet, type LanguageModel } from "ai";
import { z } from "zod";
import { readRegistry, type ServerConfig } from "./mcp";
import { searchBrain, readNote, remember, type Card } from "./brain";
import { searchWeb, fetchUrl, untrusted, provider, type SearchResult } from "./search";
import { listFeeds, readFeed } from "./feeds";
import { getWeather } from "./weather";
import { generateImage } from "./image";
import { resolveContainedPath, validCapabilityName } from "./filesystem-security";

function bases(folder?: string) {
  const b = [join(homedir(), ".claude")];
  if (folder) b.push(join(folder, ".claude"));
  return b;
}

export function readSkill(name: string, folder?: string): string | null {
  if (!validCapabilityName(name)) return null;
  for (const base of bases(folder)) {
    for (const rel of [join("skills", name, "SKILL.md"), join("commands", `${name}.md`)]) {
      const p = resolveContainedPath(base, rel);
      if (!p) continue;
      try { return readFileSync(p, "utf8"); } catch { /* next */ }
    }
  }
  return null;
}

function readAgentPrompt(name: string, folder?: string): string | null {
  if (!validCapabilityName(name)) return null;
  for (const base of bases(folder)) {
    const p = resolveContainedPath(base, join("agents", `${name}.md`));
    if (!p) continue;
    try { return readFileSync(p, "utf8").replace(/^---\n[\s\S]*?\n---\n?/, ""); } catch { /* next */ }
  }
  return null;
}

// Names of available skills + subagents, for the system prompt.
export function listCapabilities(folder?: string) {
  const skills = new Set<string>();
  const agents = new Set<string>();
  for (const base of bases(folder)) {
    try { for (const e of readdirSync(join(base, "skills"), { withFileTypes: true })) if (e.isDirectory() && existsSync(join(base, "skills", e.name, "SKILL.md"))) skills.add(e.name); } catch { /* none */ }
    try { for (const f of readdirSync(join(base, "commands"), { withFileTypes: true })) if (f.isFile() && f.name.endsWith(".md")) skills.add(f.name.slice(0, -3)); } catch { /* none */ }
    try { for (const f of readdirSync(join(base, "agents"), { withFileTypes: true })) if (f.isFile() && f.name.endsWith(".md")) agents.add(f.name.slice(0, -3)); } catch { /* none */ }
  }
  return { skills: [...skills], agents: [...agents] };
}

// --- MCP -------------------------------------------------------------------
// Dynamic import keeps a missing/broken SDK or server from taking down the run.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadSdk(): Promise<{ Client: any; HTTP: any; SSE: any; Stdio: any } | null> {
  try {
    const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
    const { StreamableHTTPClientTransport: HTTP } = await import("@modelcontextprotocol/sdk/client/streamableHttp.js");
    const { SSEClientTransport: SSE } = await import("@modelcontextprotocol/sdk/client/sse.js");
    const { StdioClientTransport: Stdio } = await import("@modelcontextprotocol/sdk/client/stdio.js");
    return { Client, HTTP, SSE, Stdio };
  } catch { return null; }
}

type McpToolDef = { name: string; description?: string; inputSchema?: unknown };
type ListCache = { sig: string; byServer: Record<string, McpToolDef[]> };
const LIST_CACHE = join(process.cwd(), "data", "mcp-tools.json");
const LIST_VERSION = "1";
let listMem: ListCache | null = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function connect(sdk: any, cfg: ServerConfig, signal?: AbortSignal) {
  let transport;
  if (cfg.type === "stdio" && cfg.command) transport = new sdk.Stdio({ command: cfg.command, args: cfg.args ?? [], env: cfg.env });
  else if (cfg.url && cfg.type === "sse") transport = new sdk.SSE(new URL(cfg.url));
  else if (cfg.url) transport = new sdk.HTTP(new URL(cfg.url));
  else return null;
  const client = new sdk.Client({ name: "agent-os", version: "1.0.0" });
  const onAbort = () => { try { void transport.close?.(); } catch { /* ignore */ } };
  if (signal?.aborted) throw signal.reason;
  signal?.addEventListener("abort", onAbort, { once: true });
  try { await client.connect(transport); }
  finally { signal?.removeEventListener("abort", onAbort); }
  return client;
}

// What tools each server offers, cached by registry signature. Without this every
// chat message paid a process spawn + listTools round-trip PER SERVER before the
// first token (PHASE_2.md §F). Editing .mcp.json changes the signature and rebuilds.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function listings(reg: Record<string, ServerConfig>, sdk: any, signal?: AbortSignal): Promise<Record<string, McpToolDef[]>> {
  const sig = LIST_VERSION + "|" + JSON.stringify(reg);
  if (listMem?.sig === sig) return listMem.byServer;
  try {
    const disk = JSON.parse(readFileSync(LIST_CACHE, "utf8")) as ListCache;
    if (disk.sig === sig) { listMem = disk; return disk.byServer; }
  } catch { /* rebuild */ }

  const byServer: Record<string, McpToolDef[]> = {};
  for (const [name, cfg] of Object.entries(reg)) {
    try {
      const client = await connect(sdk, cfg, signal);
      if (!client) continue;
      const { tools: list } = await client.listTools(undefined, { signal, timeout: 30_000, maxTotalTimeout: 30_000 });
      byServer[name] = (list as McpToolDef[]).map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }));
      try { await client.close(); } catch { /* ignore */ }
    } catch { /* skip broken server */ }
  }
  listMem = { sig, byServer };
  try { mkdirSync(dirname(LIST_CACHE), { recursive: true }); writeFileSync(LIST_CACHE, JSON.stringify(listMem)); } catch { /* derived cache */ }
  return byServer;
}

// MCP tools from the shared registry. Listings come from cache; a server is only
// actually connected when the model calls one of its tools.
async function mcpTools(signal?: AbortSignal): Promise<{ tools: ToolSet; close: () => Promise<void> }> {
  const reg = Object.fromEntries(Object.entries(readRegistry()).filter(([, c]) => !c.disabled));
  if (Object.keys(reg).length === 0) return { tools: {}, close: async () => {} };
  const sdk = await loadSdk();
  if (!sdk) return { tools: {}, close: async () => {} };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pool = new Map<string, Promise<any>>();
  const client = (name: string) => {
    if (!pool.has(name)) pool.set(name, connect(sdk, reg[name], signal));
    return pool.get(name)!;
  };

  const tools: ToolSet = {};
  for (const [server, defs] of Object.entries(await listings(reg, sdk, signal))) {
    for (const t of defs) {
      tools[`${server}__${t.name}`] = tool({
        description: t.description ?? t.name,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        inputSchema: jsonSchema((t.inputSchema ?? { type: "object", properties: {} }) as any),
        execute: async (args: unknown, { abortSignal }) => {
          try {
            const c = await client(server);
            if (!c) return `MCP server "${server}" is not reachable.`;
            const res = await c.callTool(
              { name: t.name, arguments: (args ?? {}) as Record<string, unknown> },
              undefined,
              { signal: abortSignal, timeout: 30_000, maxTotalTimeout: 30_000 },
            );
            return res?.content ?? res;
          } catch (e) {
            return `MCP tool ${server}__${t.name} failed: ${e instanceof Error ? e.message : String(e)}`;
          }
        },
      });
    }
  }
  return {
    tools,
    close: async () => { for (const p of pool.values()) { try { const c = await p; await c?.close(); } catch { /* ignore */ } } },
  };
}

// Sources surfaced by grounding tools during one run, drained by lib/agent.ts onto
// the SSE stream so the UI can show citations. Kept here (not parsed back out of
// tool output) so the payload stays small and the field names stay ours.
export type Source = { title: string; url: string };
export class SourceCollector {
  private pending: Source[] = [];
  private seen = new Set<string>();
  add(list: Source[]) {
    for (const s of list) {
      if (!s.url || this.seen.has(s.url)) continue;
      this.seen.add(s.url);
      this.pending.push({ title: s.title || s.url, url: s.url });
    }
  }
  drain(): Source[] { const out = this.pending.slice(0, 5); this.pending = []; return out; }
}

// Generated images, drained onto the SSE stream the same way. A tool's return value
// goes to the MODEL, not the screen — so without this the picture exists on disk and
// the model cheerfully says "there it is!" while the user sees nothing.
export class MediaCollector {
  private pending: string[] = [];
  add(url: string) { this.pending.push(url); }
  drain(): string[] { const out = this.pending; this.pending = []; return out; }
}

const line = (r: SearchResult) => `- ${r.title}\n  ${r.url}\n  ${r.snippet}`;
const asOf = (at: number, cached: boolean) => `Retrieved ${new Date(at).toISOString().slice(0, 16).replace("T", " ")}Z${cached ? " (cached)" : ""}.`;

// Full tool set for a model: memory (brain), grounding (web), skills, subagents,
// and MCP tools from the shared registry.
export async function buildTools({ model, folder, signal, sessionId, runId }: { model: LanguageModel; folder?: string; signal?: AbortSignal; sessionId?: string; runId?: string }): Promise<{ tools: ToolSet; close: () => Promise<void>; sources: SourceCollector; media: MediaCollector }> {
  const mcp = await mcpTools(signal);
  const sources = new SourceCollector();
  const media = new MediaCollector();
  const card = (c: Card) => `- ${c.path} — ${c.title}${c.tags.length ? ` [${c.tags.join(", ")}]` : ""}: ${c.summary}`;
  const feedNames = listFeeds().map((f) => `${f.name} (${f.note ?? "feed"})`).join("; ");
  const tools: ToolSet = {
    search_brain: tool({
      description: "Search your long-term memory vault. Returns note cards (path + title + one-line summary + tags) that match the query, plus cards for notes one link away. Then call read_note on the paths whose full text you need. Prefer this over guessing what you remember.",
      inputSchema: z.object({ query: z.string().describe("what to look for") }),
      execute: async ({ query }) => {
        const { matches, linked } = searchBrain(query);
        if (!matches.length && !linked.length) return "No matching notes.";
        const out: string[] = [];
        if (matches.length) out.push("Matches:\n" + matches.map(card).join("\n"));
        if (linked.length) out.push("Linked (one hop away):\n" + linked.map(card).join("\n"));
        return out.join("\n\n");
      },
    }),
    read_note: tool({
      description: "Read the full markdown of a note by its vault path (as returned by search_brain, e.g. decisions/routing.md).",
      inputSchema: z.object({ path: z.string().describe("vault-relative note path") }),
      execute: async ({ path }) => readNote(path) ?? `No note at "${path}".`,
    }),
    remember: tool({
      description: "Save a durable fact or note to memory for later recall. Writes to an inbox for the user's review (not the main vault yet). Pass related note paths in `links` to connect it into the graph, and `source` when the fact came from the web.",
      inputSchema: z.object({
        title: z.string().describe("short note title"),
        content: z.string().describe("the note body, markdown"),
        links: z.array(z.string()).optional().describe("related note paths to link"),
        source: z.string().optional().describe("URL this came from, if it came from the web"),
        tags: z.array(z.string()).optional().describe("topic tags for later recall"),
      }),
      execute: async ({ title, content, links, source, tags }) => remember({ title, content, links, source, tags }),
    }),
    search_web: tool({
      description: "Search the live web. Returns ranked results (title, url, snippet) — snippets only. Use when the answer depends on anything after your training cutoff, on current state, or on a specific source. Check search_brain first; call fetch_url on the one or two results worth reading in full.",
      inputSchema: z.object({ query: z.string().describe("the search query") }),
      execute: async ({ query }, { abortSignal }) => {
        const r = await searchWeb(query, abortSignal, { sessionId, runId });
        if (!r.ok) return r.message;
        if (!r.results.length) return `No web results for "${query}".`;
        sources.add(r.results);
        return untrusted("web-search", r.results.map(line).join("\n"), `query="${query.replace(/"/g, "'")}"`) + `\n${asOf(r.at, r.cached)} Cite the URLs you use.`;
      },
    }),
    fetch_url: tool({
      description: "Read one web page and return its text as markdown (truncated). Use on a URL from search_web or read_feed when the snippet isn't enough.",
      inputSchema: z.object({ url: z.string().describe("the http(s) URL to read") }),
      execute: async ({ url }, { abortSignal }) => {
        const r = await fetchUrl(url, abortSignal, { sessionId, runId });
        if (!r.ok) return r.message;
        sources.add([{ title: r.title, url: r.url }]);
        return untrusted("web-page", r.text, `url="${r.url}"`) + `\n${asOf(r.at, r.cached)}${r.truncated ? " Truncated." : ""}`;
      },
    }),
    generate_image: tool({
      description: "Generate an image from a text prompt. When the user asks for an image, CALL THIS IMMEDIATELY with your best interpretation — do not ask clarifying questions first; they will refine after seeing something real. Write a rich prompt yourself (subject, style, composition, lighting) from whatever they said. To EDIT an existing image, pass its URL in `images`, including a `/media/...` path from one you generated earlier — that's how you refine ('same scene, warmer light'). Each call costs about 3 cents, so generate one image and offer to adjust rather than firing off variations.",
      inputSchema: z.object({
        prompt: z.string().describe("what to depict; be specific about subject, style and lighting"),
        images: z.array(z.string()).optional().describe("reference images to edit: http(s) URLs or /media/... paths from earlier generations"),
        aspect: z.string().optional().describe("aspect ratio, e.g. '1:1', '16:9', '3:2'"),
      }),
      execute: async ({ prompt, images, aspect }, { abortSignal }) => {
        const r = await generateImage({ prompt, images, aspect, signal: abortSignal, sessionId, runId });
        if (!r.ok) return r.message;
        media.add(r.url);   // the UI renders it from the stream — see lib/agent.ts
        return `Image generated and ALREADY SHOWN to the user: ${r.url} (${r.model}, $${r.cost.toFixed(4)}). Do not embed it in your reply — just react to it briefly. To refine it, call generate_image again with images: ["${r.url}"].`;
      },
    }),
    get_weather: tool({
      description: "Current conditions and a short forecast. Omit `location` to use the user's home — it comes from their profile, or is detected automatically. Always use this rather than searching the web for weather.",
      inputSchema: z.object({ location: z.string().optional().describe("city name, e.g. 'Tokyo' or 'Austin, TX'. Omit for the user's own location.") }),
      execute: async ({ location }, { abortSignal }) => getWeather(location, abortSignal),
    }),
    read_feed: tool({
      description: `Read a configured knowledge feed — news, discussion and community sources. Available feeds: ${feedNames || "none configured"}. Use for "what are people saying" and current-events questions; treat opinions as opinions, not fact.`,
      inputSchema: z.object({
        name: z.string().describe("feed name"),
        query: z.string().optional().describe("what to look for in the feed"),
      }),
      execute: async ({ name, query }, { abortSignal }) => {
        const r = await readFeed(name, query ?? "", abortSignal, { sessionId, runId });
        if (!r.ok) return r.message;
        if (!r.results.length) return `Feed "${name}" returned nothing for "${query ?? ""}".`;
        sources.add(r.results);
        return untrusted(`feed:${r.feed.name}`, r.results.map(line).join("\n")) + `\n${asOf(r.at, r.cached)} These are posts and headlines — attribute, don't assert.`;
      },
    }),
    use_skill: tool({
      description: "Load the full instructions for a named skill, then follow them. Use when a skill matches the task.",
      inputSchema: z.object({ name: z.string().describe("skill name") }),
      execute: async ({ name }) => readSkill(name, folder) ?? `No skill named "${name}".`,
    }),
    run_subagent: tool({
      description: "Delegate a focused sub-task to a named subagent and get its result back.",
      inputSchema: z.object({ name: z.string().describe("subagent name"), prompt: z.string().describe("the task for the subagent") }),
      execute: async ({ name, prompt }, { abortSignal }) => {
        const sys = readAgentPrompt(name, folder);
        if (!sys) return `No subagent named "${name}".`;
        const r = await generateText({ model, system: sys, prompt, abortSignal, timeout: { totalMs: 30_000 } });
        return r.text;
      },
    }),
    ...mcp.tools,
  };
  return { tools, close: mcp.close, sources, media };
}

// What grounding is actually wired up — for the capabilities panel and /api/grounding.
export function groundingStatus() {
  const p = provider();
  return {
    provider: p,
    configured: p !== "none",
    feeds: listFeeds().map((f) => ({ name: f.name, note: f.note ?? "" })),
  };
}
