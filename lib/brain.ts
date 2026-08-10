import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "fs";
import { join, relative, dirname } from "path";
import { resolveContainedPath } from "./filesystem-security";

// The brain: an Obsidian-style index over the markdown vault. Every note becomes a
// lightweight "card" (title + summary + tags + [[links]]) so a model can skim what
// exists before spending tokens reading full notes — progressive disclosure, the
// same pattern skills use. No embeddings/vector store here (see PHASE_1.md).

const VAULT = process.env.VAULT_PATH ?? join(process.cwd(), "vault-sample");
const CACHE = join(process.cwd(), "data", "brain-index.json");
const SKIP = new Set(["node_modules", ".git", ".obsidian", ".trash"]);
// Bump when the index shape or parsing logic changes, so an existing on-disk cache
// is treated as stale even if no vault file's mtime moved.
const CACHE_VERSION = "2";

export type Card = {
  path: string;     // vault-relative, e.g. "decisions/routing.md"
  title: string;
  summary: string;
  tags: string[];
  links: string[];  // resolved vault-relative paths this note points to
};

type Index = {
  sig: string;                          // mtime signature, for cache invalidation
  cards: Card[];
  backlinks: Record<string, string[]>;  // path -> paths that link to it
};

let mem: Index | null = null;

function walk(dir: string, out: string[]) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.name.startsWith(".") || SKIP.has(e.name)) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (e.isFile() && e.name.endsWith(".md")) out.push(full);
  }
}

function signature(files: string[]): string {
  return CACHE_VERSION + "|" + files
    .map((f) => { try { return `${f}:${statSync(f).mtimeMs}`; } catch { return `${f}:0`; } })
    .sort()
    .join("|");
}

function parseFrontmatter(txt: string): { fm: Record<string, string>; body: string } {
  const m = txt.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { fm: {}, body: txt };
  const fm: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const mm = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (mm) fm[mm[1].toLowerCase()] = mm[2].trim().replace(/^["']|["']$/g, "");
  }
  return { fm, body: txt.slice(m[0].length) };
}

function parseTags(v?: string): string[] {
  if (!v) return [];
  return v.replace(/^\[|\]$/g, "").split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
}

// First meaningful line of the body — used when a note has no `summary:` frontmatter,
// so nothing in an existing vault is ever invisible to search.
function autoSummary(body: string): string {
  for (let line of body.split("\n")) {
    line = line.trim();
    if (!line || line.startsWith("#")) continue;
    line = line.replace(/^[-*>\s]+/, "");
    line = line.replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, "$1"); // [[a|b]] -> a
    line = line.replace(/[*_`#>]/g, "").trim();
    if (line) return line.length > 160 ? line.slice(0, 157) + "…" : line;
  }
  return "";
}

function firstHeading(body: string): string {
  const m = body.match(/^#{1,6}\s+(.+)$/m);
  return m ? m[1].replace(/[*_`]/g, "").trim() : "";
}

function wikilinks(body: string): string[] {
  const out: string[] = [];
  const re = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) out.push(m[1].trim());
  return out;
}

function build(files: string[], sig: string): Index {
  const byPathKey = new Map<string, string>(); // "decisions/routing" -> "decisions/routing.md"
  const byBase = new Map<string, string>();     // "routing" -> path (first wins)
  const byTitle = new Map<string, string>();    // lowercased title -> path
  const parsed: { rel: string; title: string; summary: string; tags: string[]; targets: string[] }[] = [];

  for (const f of files) {
    let txt = "";
    try { if (statSync(f).size > 500_000) continue; txt = readFileSync(f, "utf8"); } catch { continue; }
    const rel = relative(VAULT, f).split("\\").join("/");
    const { fm, body } = parseFrontmatter(txt);
    const title = fm.title || firstHeading(body) || rel.replace(/\.md$/, "").split("/").pop() || rel;
    const summary = (fm.summary || fm.description || autoSummary(body)).slice(0, 200);
    parsed.push({ rel, title, summary, tags: parseTags(fm.tags), targets: wikilinks(body) });
    byPathKey.set(rel.replace(/\.md$/, "").toLowerCase(), rel);
    const base = rel.replace(/\.md$/, "").split("/").pop()!.toLowerCase();
    if (!byBase.has(base)) byBase.set(base, rel);
    if (!byTitle.has(title.toLowerCase())) byTitle.set(title.toLowerCase(), rel);
  }

  const resolveLink = (target: string): string | null => {
    const t = target.replace(/\.md$/, "").toLowerCase();
    return byPathKey.get(t) || byBase.get(t.split("/").pop() || t) || byTitle.get(t) || null;
  };

  const cards: Card[] = [];
  const backlinks: Record<string, string[]> = {};
  for (const p of parsed) {
    const links = [...new Set(p.targets.map(resolveLink).filter((x): x is string => !!x && x !== p.rel))];
    cards.push({ path: p.rel, title: p.title, summary: p.summary, tags: p.tags, links });
    for (const l of links) (backlinks[l] ||= []).push(p.rel);
  }
  return { sig, cards, backlinks };
}

// Load the index, rebuilding only when a file's mtime changed. In-memory cache first,
// then the on-disk cache (a derived artifact — deleting it just forces a rebuild).
export function getBrain(): Index {
  const files: string[] = [];
  walk(VAULT, files);
  const sig = signature(files);
  if (mem?.sig === sig) return mem;
  try {
    const disk = JSON.parse(readFileSync(CACHE, "utf8")) as Index;
    if (disk.sig === sig) { mem = disk; return disk; }
  } catch { /* rebuild */ }
  const idx = build(files, sig);
  mem = idx;
  try { mkdirSync(dirname(CACHE), { recursive: true }); writeFileSync(CACHE, JSON.stringify(idx)); } catch { /* ok */ }
  return idx;
}

// Keyword/tag/title match over the cards, then 1-hop expansion along [[links]] and
// backlinks (cards only). The note you need is often the one a match links to.
export function searchBrain(query: string, limit = 6): { matches: Card[]; linked: Card[] } {
  const { cards, backlinks } = getBrain();
  const byPath = new Map(cards.map((c) => [c.path, c]));
  const terms = query.toLowerCase().split(/\s+/).filter((w) => w.length > 2);

  const scored = cards
    .map((c) => {
      const hay = `${c.title} ${c.summary} ${c.tags.join(" ")} ${c.path}`.toLowerCase();
      let score = 0;
      for (const t of terms) if (hay.includes(t)) score += c.title.toLowerCase().includes(t) ? 2 : 1;
      if (c.title.toLowerCase() === query.toLowerCase()) score += 5;
      return { c, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  const matches = scored.map((s) => s.c);
  const matchPaths = new Set(matches.map((m) => m.path));
  const linkedPaths = new Set<string>();
  for (const m of matches) {
    for (const l of m.links.slice(0, 5)) if (!matchPaths.has(l)) linkedPaths.add(l);
    for (const b of (backlinks[m.path] || []).slice(0, 5)) if (!matchPaths.has(b)) linkedPaths.add(b);
  }
  const linked = [...linkedPaths].map((p) => byPath.get(p)).filter((x): x is Card => !!x);
  return { matches, linked };
}

// Full markdown for one note, guarded against path traversal outside the vault.
export function readNote(path: string): string | null {
  const full = resolveContainedPath(VAULT, path.split("\\").join("/"));
  if (!full) return null;
  try { return readFileSync(full, "utf8"); } catch { return null; }
}

// Graph payload for the /brain UI.
export function brainGraph(): { cards: Card[]; edges: [string, string][]; backlinks: Record<string, string[]> } {
  const { cards, backlinks } = getBrain();
  const edges: [string, string][] = [];
  for (const c of cards) for (const l of c.links) edges.push([c.path, l]);
  return { cards, edges, backlinks };
}

// Write-back: save a durable fact as a linked note. Lands in inbox/ for the user's
// review (suggest-only) rather than straight into the canonical graph.
export function remember({ title, content, links = [], source, tags = [] }: {
  title: string; content: string; links?: string[]; source?: string; tags?: string[];
}): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || `note-${Date.now()}`;
  const dir = resolveContainedPath(VAULT, "inbox");
  if (!dir) return "Memory write refused: inbox resolves outside the configured vault.";
  try { mkdirSync(dir, { recursive: true }); } catch { /* ok */ }
  const summary = (content.split("\n").map((s) => s.trim()).find(Boolean) || "").slice(0, 160);
  const today = new Date().toISOString().slice(0, 10);
  const allTags = [...new Set(["inbox", ...tags.map((t) => t.trim()).filter(Boolean)])];
  const fm = [
    "---",
    `title: ${title}`,
    `summary: ${summary.replace(/\s+/g, " ")}`,
    `tags: [${allTags.join(", ")}]`,
    // Provenance: a fact from the web is only as good as where it came from, and
    // "when" decides whether it's still true (PHASE_2.md §G).
    ...(source ? [`source: ${source}`, `retrieved: ${today}`] : []),
    `updated: ${today}`,
    "---",
    "",
  ].join("\n");
  const related = links.length ? "\n\nRelated: " + links.map((l) => `[[${l.replace(/\.md$/, "")}]]`).join(" ") : "";
  writeFileSync(join(dir, `${slug}.md`), fm + content.trim() + related + "\n");
  mem = null; // invalidate so the new note is searchable immediately
  return `Saved to inbox/${slug}.md for your review.`;
}
