export type SystemNodeKind = "interface" | "runtime" | "provider" | "memory" | "capability" | "observability";

export type SystemNode = {
  id: string;
  label: string;
  kind: SystemNodeKind;
  x: number;
  y: number;
  summary: string;
  detail: string;
  href?: string;
  optional?: boolean;
};

export type SystemLink = {
  from: string;
  to: string;
  label: string;
  secondary?: boolean;
};

// The map mirrors the two real chat paths and shared capabilities documented in
// CLAUDE.md. Keep product concepts here; live counts/status are layered on by the UI.
export const SYSTEM_NODES: SystemNode[] = [
  { id: "workspace", label: "Workspace UI", kind: "interface", x: 130, y: 280, summary: "Persistent session workspace", detail: "SessionView dispatches each conversation to the unified agent runtime or the Claude subscription runtime.", href: "/workspace" },
  { id: "sessions", label: "Conversation DB", kind: "memory", x: 130, y: 470, summary: "Durable SQLite conversations", detail: "Versioned private SQLite storage persists sessions, ordered transcripts, Claude resume handles, context summaries, search indexes, and migration records. Browser localStorage is only a lossless legacy import source." },
  { id: "agent-runtime", label: "Agent runtime", kind: "runtime", x: 430, y: 180, summary: "Primary OpenRouter-first loop", detail: "The /api/agent AI-SDK loop streams model output and shared tool activity for Auto, cloud, direct Anthropic, and local sessions.", href: "/workspace" },
  { id: "claude-runtime", label: "Claude subscription", kind: "runtime", x: 430, y: 400, summary: "Secondary Claude CLI path", detail: "The /api/claude route runs the authenticated Claude CLI with streaming, resume handles, native commands, and its own connector access.", href: "/workspace" },
  { id: "router", label: "Auto router", kind: "runtime", x: 710, y: 110, summary: "Category-to-model resolution", detail: "Auto sessions classify the task, resolve config/routing.yaml, and select a model. The Golden Bench refreshes eligible model choices." },
  { id: "golden-bench", label: "Golden Bench", kind: "observability", x: 430, y: 50, summary: "Model evaluation and routing", detail: "OpenRouter model metadata and Artificial Analysis scores rank tool-capable models and maintain routing constraints.", href: "/bench" },
  { id: "openrouter", label: "OpenRouter", kind: "provider", x: 1030, y: 50, summary: "Primary cloud backbone", detail: "Unprefixed model IDs resolve through OpenRouter. This is the default provider path for Auto and cloud sessions." },
  { id: "anthropic-direct", label: "Anthropic direct", kind: "provider", x: 1100, y: 150, summary: "Optional direct API", detail: "anthropic-direct/* model IDs use the direct Anthropic API and require ANTHROPIC_API_KEY.", optional: true },
  { id: "ollama", label: "Ollama", kind: "provider", x: 1030, y: 250, summary: "Optional local inference", detail: "ollama/* model IDs use the configured local OpenAI-compatible Ollama endpoint.", optional: true },
  { id: "profile-context", label: "Profile context", kind: "memory", x: 700, y: 270, summary: "Always-on memory slice", detail: "Small profile notes and machine-readable fields are injected into every unified agent turn." },
  { id: "memory-vault", label: "Memory vault", kind: "memory", x: 700, y: 380, summary: "Linked markdown brain", detail: "The unified runtime searches cards, reads full notes, follows wikilinks, and writes reviewed durable memories.", href: "/brain" },
  { id: "tool-registry", label: "Tool registry", kind: "capability", x: 930, y: 360, summary: "Shared capability assembly", detail: "The unified runtime builds built-in tools, MCP clients, skills, and subagents for each model call.", href: "/settings" },
  { id: "mcp", label: "MCP servers", kind: "capability", x: 1240, y: 300, summary: "Configured external tools", detail: "The shared .mcp.json registry is validated and redacted for the UI; Claude also exposes authenticated account connectors.", href: "/settings" },
  { id: "skills", label: "Skills & commands", kind: "capability", x: 1280, y: 400, summary: "Progressive instructions", detail: "Personal and project SKILL.md files and commands can be loaded on demand by tool-capable models.", href: "/settings" },
  { id: "subagents", label: "Subagents", kind: "capability", x: 1190, y: 500, summary: "Delegated specialist work", detail: "Personal and project agent definitions are exposed through run_subagent in the unified runtime and natively to Claude.", href: "/settings" },
  { id: "grounding", label: "Grounding", kind: "capability", x: 850, y: 500, summary: "Search, URL, feeds, weather", detail: "Current information comes from configured web search, URL extraction, feeds, and keyless weather tools." },
  { id: "media", label: "Media jobs", kind: "capability", x: 620, y: 510, summary: "Image and video generation", detail: "Tool calls dispatch image and video jobs, store outputs under public/media, and expose them in the Gallery.", href: "/gallery" },
  { id: "usage", label: "Usage metrics", kind: "observability", x: 320, y: 500, summary: "Calls, tokens, limits", detail: "Model and search activity is appended to the usage log and summarized by the Metrics console.", href: "/metrics" },
];

export const SYSTEM_LINKS: SystemLink[] = [
  { from: "workspace", to: "agent-runtime", label: "Auto / cloud / local" },
  { from: "workspace", to: "claude-runtime", label: "Subscription sessions", secondary: true },
  { from: "workspace", to: "sessions", label: "Persist state" },
  { from: "agent-runtime", to: "sessions", label: "Context + terminal state" },
  { from: "claude-runtime", to: "sessions", label: "Terminal state", secondary: true },
  { from: "agent-runtime", to: "router", label: "Resolve model" },
  { from: "golden-bench", to: "router", label: "Refresh routing" },
  { from: "router", to: "openrouter", label: "Default cloud" },
  { from: "router", to: "anthropic-direct", label: "Direct prefix" },
  { from: "router", to: "ollama", label: "Local prefix" },
  { from: "agent-runtime", to: "profile-context", label: "Inject profile" },
  { from: "agent-runtime", to: "memory-vault", label: "Brain tools" },
  { from: "agent-runtime", to: "tool-registry", label: "Build tools" },
  { from: "claude-runtime", to: "tool-registry", label: "Native registry", secondary: true },
  { from: "tool-registry", to: "mcp", label: "MCP clients" },
  { from: "tool-registry", to: "skills", label: "use_skill" },
  { from: "tool-registry", to: "subagents", label: "run_subagent" },
  { from: "agent-runtime", to: "grounding", label: "Current data" },
  { from: "agent-runtime", to: "media", label: "Generate media" },
  { from: "agent-runtime", to: "usage", label: "Log usage" },
];
