import { NextRequest, NextResponse } from "next/server";
import { readdirSync, readFileSync, existsSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import { resolveAllowedPath, resolveContainedPath } from "@/lib/filesystem-security";

export const runtime = "nodejs";

type Item = { name: string; description: string; kind: "command" | "skill"; scope: string };

// Custom commands: markdown files in .claude/commands/ (nested dirs namespace with ":").
function scanCommands(base: string, scope: string): Item[] {
  const out: Item[] = [];
  function walk(dir: string, prefix: string) {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.isDirectory()) walk(join(dir, e.name), `${prefix}${e.name}:`);
      else if (e.isFile() && e.name.endsWith(".md")) out.push({ name: prefix + e.name.slice(0, -3), description: descOf(join(dir, e.name)), kind: "command", scope });
    }
  }
  walk(base, "");
  return out;
}

// Skills: each is a folder with a SKILL.md (custom commands have merged into skills upstream).
function scanSkills(base: string, scope: string): Item[] {
  const out: Item[] = [];
  let entries;
  try { entries = readdirSync(base, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const skill = resolveContainedPath(base, join(e.name, "SKILL.md"));
    if (skill && existsSync(skill)) out.push({ name: e.name, description: descOf(skill), kind: "skill", scope });
  }
  return out;
}

function descOf(file: string): string {
  try {
    const txt = readFileSync(file, "utf8");
    const fm = txt.match(/^---\n([\s\S]*?)\n---/);
    if (fm) { const d = fm[1].match(/description:\s*(.+)/i); if (d) return d[1].trim().replace(/^["']|["']$/g, ""); }
    const first = txt.replace(/^---\n[\s\S]*?\n---\n?/, "").split("\n").find((l) => l.trim());
    return (first ?? "").replace(/^#+\s*/, "").slice(0, 80);
  } catch { return ""; }
}

// GET /api/commands?dir=<abs> — user-invocable custom commands + skills (personal + project).
export async function GET(req: NextRequest) {
  const requested = req.nextUrl.searchParams.get("dir");
  const dir = requested ? resolveAllowedPath(requested) : null;
  if (requested && !dir) return NextResponse.json({ error: "directory is outside AGENT_OS_ALLOWED_ROOTS" }, { status: 403 });
  const all: Item[] = [
    ...scanCommands(join(homedir(), ".claude", "commands"), "personal"),
    ...scanSkills(join(homedir(), ".claude", "skills"), "personal"),
  ];
  if (dir) {
    all.push(...scanCommands(join(dir, ".claude", "commands"), "project"));
    all.push(...scanSkills(join(dir, ".claude", "skills"), "project"));
  }
  const map = new Map<string, Item>();
  for (const c of all) map.set(c.name, c); // project overrides personal
  return NextResponse.json({ commands: [...map.values()] });
}
