import { existsSync, realpathSync } from "fs";
import { homedir } from "os";
import { dirname, isAbsolute, relative, resolve } from "path";

export function allowedRoots({
  raw = process.env.AGENT_OS_ALLOWED_ROOTS,
  nodeEnv = process.env.NODE_ENV,
  home = homedir(),
}: {
  raw?: string;
  nodeEnv?: string;
  home?: string;
} = {}): string[] {
  const configured = (raw ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  const roots = configured.length ? configured : nodeEnv === "production" ? [] : [home];
  return [...new Set(roots.filter(isAbsolute).map((root) => resolve(root)))];
}

function canonical(path: string): string {
  let cursor = resolve(path);
  const suffix: string[] = [];
  while (!existsSync(cursor)) {
    const parent = dirname(cursor);
    if (parent === cursor) break;
    suffix.unshift(cursor.slice(parent.length + (parent.endsWith("/") ? 0 : 1)));
    cursor = parent;
  }
  const real = existsSync(cursor) ? realpathSync(cursor) : cursor;
  return resolve(real, ...suffix);
}

function contained(path: string, root: string): boolean {
  const rel = relative(root, path);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

export function resolveAllowedPath(candidate: string, roots = allowedRoots()): string | null {
  if (!candidate || !isAbsolute(candidate)) return null;
  const target = canonical(candidate);
  for (const root of roots) {
    if (contained(target, canonical(root))) return target;
  }
  return null;
}

export function resolveContainedPath(root: string, candidate: string): string | null {
  if (typeof candidate !== "string" || !candidate || isAbsolute(candidate)) return null;
  return resolveAllowedPath(resolve(root, candidate), [root]);
}

export function validCapabilityName(name: string): boolean {
  return typeof name === "string" && /^[A-Za-z0-9][A-Za-z0-9_:-]{0,127}$/.test(name);
}
