import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";
import { parseServerConfig, publicServer, readRegistry, redactMcpTarget, validServerName, writeRegistry } from "@/lib/mcp";
import { claudeEnv } from "@/lib/claude-env";
import { mcpPatchRequestSchema, mcpPostRequestSchema, readValidatedJson } from "@/lib/api-contracts";

export const runtime = "nodejs";

// GET /api/mcp — merged view: shared registry (.mcp.json, editable) + `claude mcp list`
// (account connectors like the Google Drive one).
export async function GET() {
  const registry = readRegistry();
  const servers: { name: string; target: string; status: string; connected: boolean; source: string; disabled?: boolean }[] =
    Object.entries(registry).map(([name, config]) => publicServer(name, config));
  const out = await run("claude", ["mcp", "list"]);
  for (const line of out.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const m = line.match(/^(.+?):\s+(.*?)\s+-\s+(.*)$/);
    if (!m) continue;
    const name = m[1].trim();
    if (servers.some((s) => s.name === name)) continue;
    servers.push({ name, target: redactMcpTarget(m[2].trim()), status: m[3].trim(), connected: /connected|✔|✓/i.test(m[3]), source: "connector" });
  }
  return NextResponse.json({ servers });
}

// POST /api/mcp  { name, config } — add/update a server in the shared registry.
export async function POST(req: NextRequest) {
  const parsedRequest = await readValidatedJson(req, mcpPostRequestSchema);
  if (!parsedRequest.ok) return parsedRequest.response;
  const { name, config } = parsedRequest.data;
  if (typeof name !== "string" || !validServerName(name)) {
    return NextResponse.json({ error: "name must use only letters, numbers, underscores, and hyphens" }, { status: 400 });
  }
  let parsed;
  try { parsed = parseServerConfig(config); }
  catch { return NextResponse.json({ error: "invalid MCP server configuration" }, { status: 400 }); }
  const reg = readRegistry();
  reg[name] = parsed;
  writeRegistry(reg);
  return NextResponse.json({ ok: true, servers: Object.keys(reg) });
}

// PATCH /api/mcp  { name, disabled } — turn a server off without losing its config.
export async function PATCH(req: NextRequest) {
  const parsedRequest = await readValidatedJson(req, mcpPatchRequestSchema);
  if (!parsedRequest.ok) return parsedRequest.response;
  const { name, disabled } = parsedRequest.data;
  const reg = readRegistry();
  if (!name || !reg[name]) return NextResponse.json({ error: "unknown server" }, { status: 404 });
  reg[name] = { ...reg[name], disabled: !!disabled };
  writeRegistry(reg);
  return NextResponse.json({ ok: true, name, disabled: !!disabled });
}

// DELETE /api/mcp?name= — remove a server from the shared registry.
export async function DELETE(req: NextRequest) {
  const name = req.nextUrl.searchParams.get("name");
  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
  const reg = readRegistry();
  delete reg[name];
  writeRegistry(reg);
  return NextResponse.json({ ok: true, servers: Object.keys(reg) });
}

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve) => {
    const child = spawn(process.env.CLAUDE_BIN || cmd, args, { env: claudeEnv() });
    let out = "";
    const timer = setTimeout(() => { child.kill(); resolve(out); }, 20_000);
    child.stdout.on("data", (d) => (out += d));
    child.on("error", () => { clearTimeout(timer); resolve(out); });
    child.on("close", () => { clearTimeout(timer); resolve(out); });
  });
}
