import { readFileSync } from "fs";
import { join } from "path";
import { parse } from "yaml";
import { safeFetch, cacheGet, cacheSet, strip, type SearchResult } from "./search";
import { logSearch } from "./costlog";
import { redditConfigured, redditToken, redditHeaders } from "./reddit";

// The long tail of grounding — news, gaming, film, forums — as declarative config
// (config/feeds.yaml). One parser per *kind*, never one per source: adding a feed
// must stay a YAML entry, not a code change (PHASE_2.md §B).

// The shape-describing half of a feed — reused by `auth` so an authenticated
// variant can point at a different endpoint with a different response shape.
type Shape = {
  kind?: "rss" | "json";
  url?: string;
  /** Used when no query is given — search URLs usually 404 on an empty `q`. */
  urlNoQuery?: string;
  path?: string;                                          // json: dot path to the item array
  fields?: { title?: string; url?: string; text?: string }; // json: per-item field paths
  urlPrefix?: string;                                      // json: for relative links
};

export type Feed = Shape & {
  name: string;
  kind: "rss" | "json";
  url: string;
  note?: string;
  /** Used INSTEAD of the fields above when credentials for `provider` are configured. */
  auth?: Shape & { provider: string };
};

const FEEDS = join(process.cwd(), "config", "feeds.yaml");
const TTL = 30 * 60 * 1000; // 30m — feeds move faster than pages, slower than nothing

export function listFeeds(): Feed[] {
  try {
    const cfg = parse(readFileSync(FEEDS, "utf8")) as { feeds?: Feed[] };
    return (cfg?.feeds ?? []).filter((f) => f?.name && f?.url && (f.kind === "rss" || f.kind === "json"));
  } catch { return []; } // no config, or malformed — grounding still works without feeds
}

function dig(obj: unknown, path?: string): unknown {
  if (!path) return undefined;
  return path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);
}

// Exported so the shape of a real feed response can be checked without the network
// (rate-limited sources like Reddit can't be relied on in a test run).
export function parseRss(xml: string): SearchResult[] {
  const items = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) ?? [];
  return items.map((it) => {
    const title = strip(it.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
    // RSS puts the link in the element body; Atom puts it in href=.
    const link = it.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1]?.trim()
      || it.match(/<link[^>]*href=["']([^"']+)["']/i)?.[1]
      || "";
    const body = it.match(/<(description|summary|content)[^>]*>([\s\S]*?)<\/\1>/i)?.[2] ?? "";
    return { title, url: strip(link), snippet: strip(body).slice(0, 300) };
  }).filter((r) => r.title || r.url);
}

function parseJson(data: unknown, feed: Feed): SearchResult[] {
  const arr = feed.path ? dig(data, feed.path) : data;
  if (!Array.isArray(arr)) return [];
  const f = feed.fields ?? {};
  return arr.map((item) => {
    const url = String(dig(item, f.url) ?? "");
    return {
      title: strip(String(dig(item, f.title) ?? "")),
      url: url && feed.urlPrefix && url.startsWith("/") ? feed.urlPrefix + url : url,
      snippet: strip(String(dig(item, f.text) ?? "")).slice(0, 300),
    };
  }).filter((r) => r.title || r.url);
}

export type FeedOutcome =
  | { ok: true; feed: Feed; results: SearchResult[]; cached: boolean; at: number }
  | { ok: false; message: string };

// If a feed declares an `auth` variant and that provider's credentials are set,
// use the authenticated endpoint (higher rate limits); otherwise stay on the
// keyless one. The swap is declarative — no per-source code (PHASE_2.md §B).
async function resolveAuth(feed: Feed): Promise<{ active: Feed; headers: Record<string, string>; mode: string }> {
  const plain = { active: feed, headers: {} as Record<string, string>, mode: "public" };
  if (feed.auth?.provider !== "reddit" || !redditConfigured()) return plain;
  const token = await redditToken();
  if (!token) return plain; // bad or expired credentials — degrade, never fail the run
  const { provider: _p, ...variant } = feed.auth;
  const defined = Object.fromEntries(Object.entries(variant).filter(([, v]) => v !== undefined));
  return { active: { ...feed, ...defined } as Feed, headers: redditHeaders(token), mode: "auth" };
}

export async function readFeed(name: string, query = "", signal?: AbortSignal, attribution?: { sessionId?: string; runId?: string }): Promise<FeedOutcome> {
  const feeds = listFeeds();
  // Models guess names ("ai news", "technology"). Take the near miss rather than
  // failing — the alternative is a cheap model giving up instead of retrying.
  const want = name.trim().toLowerCase();
  const found = feeds.find((f) => f.name.toLowerCase() === want)
    ?? feeds.find((f) => want.includes(f.name.toLowerCase()) || f.name.toLowerCase().includes(want));
  if (!found) return { ok: false, message: `No feed named "${name}". Available: ${feeds.map((f) => f.name).join(", ") || "none"}.` };

  const { active: feed, headers, mode } = await resolveAuth(found);
  const q = query.trim();
  const template = (!q && feed.urlNoQuery) ? feed.urlNoQuery : feed.url;
  const url = template.replace(/\{query\}/g, encodeURIComponent(q));
  // Mode is part of the key: the two endpoints return different shapes.
  const key = `feed:${feed.name}:${mode}:${query.trim().toLowerCase()}`;
  const hit = cacheGet<SearchResult[]>(key, TTL);
  if (hit) return { ok: true, feed, results: hit.data, cached: true, at: hit.at };

  // Sources like Reddit throttle hard (429/403). Falling back to whatever we read
  // last is better than nothing — it's labeled with its age, so the model says
  // "as of <date>" instead of implying it's live.
  const stale = () => {
    const old = cacheGet<SearchResult[]>(key, Infinity);
    return old ? { ok: true as const, feed, results: old.data, cached: true, at: old.at } : null;
  };

  try {
    const res = await safeFetch(url, { signal, headers: { Accept: feed.kind === "json" ? "application/json" : "application/rss+xml, application/xml, text/xml", ...headers } });
    if (!res.ok) return stale() ?? { ok: false, message: `Feed "${feed.name}" returned HTTP ${res.status}${res.status === 429 || res.status === 403 ? " (rate-limited — try again later)" : ""}.` };
    const body = await res.text();
    let results = feed.kind === "json" ? parseJson(JSON.parse(body), feed) : parseRss(body);
    // RSS feeds ignore {query}; filter client-side so a query still narrows them.
    if (feed.kind === "rss" && query.trim()) {
      const terms = query.toLowerCase().split(/\s+/).filter((t) => t.length > 2);
      const matched = results.filter((r) => terms.some((t) => `${r.title} ${r.snippet}`.toLowerCase().includes(t)));
      if (matched.length) results = matched;
    }
    results = results.slice(0, 8);
    logSearch(`feed:${feed.name}`, "feed", attribution);
    cacheSet(key, results);
    return { ok: true, feed, results, cached: false, at: Date.now() };
  } catch (e) {
    // A dead feed must never take down the run — same posture as a broken MCP server.
    return stale() ?? { ok: false, message: `Feed "${feed.name}" unavailable: ${e instanceof Error ? e.message : String(e)}` };
  }
}
