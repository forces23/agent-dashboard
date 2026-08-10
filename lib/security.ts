export const SESSION_COOKIE = "agentos_session";

export type AccessPolicy = "disabled" | "required" | "misconfigured";

export function accessPolicy(nodeEnv: string | undefined, configuredToken: string | undefined): AccessPolicy {
  if (configuredToken) return "required";
  return nodeEnv === "production" ? "misconfigured" : "disabled";
}

const encoder = new TextEncoder();

async function sha256(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function sessionDigest(token: string): Promise<string> {
  return sha256(`agent-os-session:${token}`);
}

function cookieValue(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

export async function authenticateCredentials(
  headers: { authorization?: string; cookie?: string },
  configuredToken: string | undefined,
): Promise<boolean> {
  if (!configuredToken) return false;

  const bearer = headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (bearer) {
    const [supplied, expected] = await Promise.all([sha256(bearer), sha256(configuredToken)]);
    return supplied === expected;
  }

  const session = cookieValue(headers.cookie, SESSION_COOKIE);
  return !!session && session === await sessionDigest(configuredToken);
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function mutationOriginAllowed(request: {
  method: string;
  url: string;
  origin?: string;
  authorization?: string;
}): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return true;
  if (/^Bearer\s+.+/i.test(request.authorization ?? "")) return true;
  if (!request.origin) return false;
  try {
    return new URL(request.origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export function effectiveRequestOrigin(request: {
  url: string;
  host?: string;
  forwardedHost?: string;
  forwardedProto?: string;
}): string {
  const internal = new URL(request.url);
  // Prefer Host: Next may synthesize x-forwarded-host as "localhost" even for a direct
  // request. Reverse proxies for this app must preserve the public Host header.
  const host = request.host || request.forwardedHost?.split(",")[0]?.trim() || internal.host;
  const forwarded = request.forwardedProto?.split(",")[0]?.trim().toLowerCase();
  const protocol = forwarded === "http" || forwarded === "https" ? `${forwarded}:` : internal.protocol;
  try {
    return new URL(`${protocol}//${host}`).origin;
  } catch {
    return internal.origin;
  }
}

export function safeRedirectPath(value: string | null | undefined): string {
  return value && /^\/(?!\/)[^\u0000-\u001F\\]*$/.test(value) ? value : "/workspace";
}
