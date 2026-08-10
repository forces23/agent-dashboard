import { NextRequest, NextResponse } from "next/server";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import { resolveAllowedPath } from "@/lib/filesystem-security";

export const runtime = "nodejs";

// Subagents are markdown files in .claude/agents/ (name + description frontmatter).
function scan(base: string, scope: string) {
  const out: { name: string; description: string; scope: string }[] = [];
  let entries;
  try { entries = readdirSync(base, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (!e.isFile() || !e.name.endsWith(".md")) continue;
    out.push({ name: e.name.slice(0, -3), description: descOf(join(base, e.name)), scope });
  }
  return out;
}

function descOf(file: string): string {
  try {
    const txt = readFileSync(file, "utf8");
    const fm = txt.match(/^---\n([\s\S]*?)\n---/);
    if (fm) { const d = fm[1].match(/description:\s*(.+)/i); if (d) return d[1].trim().replace(/^["']|["']$/g, ""); }
    return "";
  } catch { return ""; }
}

// GET /api/agents?dir=<abs> — available subagents (personal + project).
export async function GET(req: NextRequest) {
  const requested = req.nextUrl.searchParams.get("dir");
  const dir = requested ? resolveAllowedPath(requested) : null;
  if (requested && !dir) return NextResponse.json({ error: "directory is outside AGENT_OS_ALLOWED_ROOTS" }, { status: 403 });
  const all = [...scan(join(homedir(), ".claude", "agents"), "personal")];
  if (dir) all.push(...scan(join(dir, ".claude", "agents"), "project"));
  const map = new Map<string, { name: string; description: string; scope: string }>();
  for (const a of all) map.set(a.name, a);
  return NextResponse.json({ agents: [...map.values()] });
}
