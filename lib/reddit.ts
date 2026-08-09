import { safeFetch } from "./search";

// Reddit app-only OAuth ("script" app + client_credentials). Unauthenticated Reddit
// allows ~10 requests/minute and 429s almost immediately; an OAuth client gets 100/min,
// free for personal, non-commercial use. Entirely optional — with no credentials set,
// lib/feeds.ts falls back to the keyless RSS endpoint.

const TOKEN_URL = "https://www.reddit.com/api/v1/access_token";

// Reddit asks for a descriptive UA and throttles generic ones harder.
export function redditUserAgent(): string {
  return process.env.REDDIT_USER_AGENT ?? "macos:agent-os-dashboard:1.0 (personal assistant)";
}

export function redditConfigured(): boolean {
  return !!(process.env.REDDIT_CLIENT_ID && process.env.REDDIT_CLIENT_SECRET);
}

let cached: { token: string; exp: number } | null = null;

// Tokens last ~1h; cached in memory and refreshed a minute early. Any failure
// returns null so the caller quietly uses the public feed instead.
export async function redditToken(): Promise<string | null> {
  if (!redditConfigured()) return null;
  if (cached && Date.now() < cached.exp) return cached.token;
  try {
    const basic = Buffer.from(`${process.env.REDDIT_CLIENT_ID}:${process.env.REDDIT_CLIENT_SECRET}`).toString("base64");
    const res = await safeFetch(TOKEN_URL, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": redditUserAgent(),
      },
      body: "grant_type=client_credentials",
    });
    if (!res.ok) { cached = null; return null; }
    const data = await res.json() as { access_token?: string; expires_in?: number };
    if (!data.access_token) return null;
    cached = { token: data.access_token, exp: Date.now() + ((data.expires_in ?? 3600) - 60) * 1000 };
    return cached.token;
  } catch { return null; }
}

export function redditHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}`, "User-Agent": redditUserAgent() };
}
