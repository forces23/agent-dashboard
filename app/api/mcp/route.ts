import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";
import { readRegistry, writeRegistry } from "@/lib/mcp";
import { claudeEnv } from "@/lib/claude-env";

export const runtime = "nodejs";

// GET /api/mcp — merged view: shared registry (.mcp.json, editable) + `claude mcp list`
// (account connectors like the Google Drive one).
export async function GET() {
  const registry = readRegistry();
  const servers: { name: string; target: string; status: string; connected: boolean; source: string; disabled?: boolean; config?: unknown }[] =
    Object.entries(registry).map(([name, c]) => ({
      name, target: c.url ?? c.command ?? "",
      status: c.disabled ? "disabled" : "configured",
      connected: !c.disabled, source: "registry", disabled: !!c.disabled, config: c,
    }));
  const out = await run("claude", ["mcp", "list"]);
  for (const line of out.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const m = line.match(/^(.+?):\s+(.*?)\s+-\s+(.*)$/);
    if (!m) continue;
    const name = m[1].trim();
    if (servers.some((s) => s.name === name)) continue;
    servers.push({ name, target: m[2].trim(), status: m[3].trim(), connected: /connected|✔|✓/i.test(m[3]), source: "connector" });
  }
  return NextResponse.json({ servers });
}

// POST /api/mcp  { name, config } — add/update a server in the shared registry.
export async function POST(req: NextRequest) {
  const { name, config } = await req.json();
  if (!name || !config) return NextResponse.json({ error: "name and config required" }, { status: 400 });
  const reg = readRegistry();
  reg[name] = config;
  writeRegistry(reg);
  return NextResponse.json({ ok: true, servers: Object.keys(reg) });
}

// PATCH /api/mcp  { name, disabled } — turn a server off without losing its config.
export async function PATCH(req: NextRequest) {
  const { name, disabled } = await req.json();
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
