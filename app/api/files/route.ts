import { NextRequest, NextResponse } from "next/server";
import { readdirSync } from "fs";
import { join, relative } from "path";
import { homedir } from "os";
import { resolveAllowedPath } from "@/lib/filesystem-security";

export const runtime = "nodejs";

const SKIP = new Set(["node_modules", ".git", ".next", "dist", "build"]);
const MAX = 200;

// GET /api/files?dir=<abs>&q=<filter> — relative file paths under `dir`, for the
// chat's `@` autocomplete. Shallow-ish walk, skips heavy/hidden dirs.
export async function GET(req: NextRequest) {
  const requested = req.nextUrl.searchParams.get("dir") || homedir();
  const allowed = resolveAllowedPath(requested);
  if (!allowed) return NextResponse.json({ error: "directory is outside AGENT_OS_ALLOWED_ROOTS" }, { status: 403 });
  const dir: string = allowed;
  const q = (req.nextUrl.searchParams.get("q") || "").toLowerCase();
  const files: string[] = [];

  function walk(d: string, depth: number) {
    if (files.length >= MAX || depth > 4) return;
    let entries;
    try { entries = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (files.length >= MAX) break;
      if (e.name.startsWith(".") || SKIP.has(e.name)) continue;
      const full = join(d, e.name);
      if (e.isDirectory()) walk(full, depth + 1);
      else {
        const rel = relative(dir, full);
        if (!q || rel.toLowerCase().includes(q)) files.push(rel);
      }
    }
  }
  walk(dir, 0);
  return NextResponse.json({ files });
}
