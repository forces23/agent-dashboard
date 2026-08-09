import { readFileSync, readdirSync, statSync, appendFileSync } from "fs";
import { join } from "path";

const VAULT = process.env.VAULT_PATH ?? join(process.cwd(), "vault-sample");

// Naive Layer 2 context loader: pull the profile plus any folder matching the topic.
// Replace with embeddings/search only when this stops being enough.
export function contextFor(topic?: string): string {
  const parts: string[] = [];
  for (const folder of ["profile", topic ?? ""].filter(Boolean)) {
    const dir = join(VAULT, folder);
    try {
      for (const f of readdirSync(dir)) {
        if (!f.endsWith(".md")) continue;
        const p = join(dir, f);
        if (statSync(p).size > 200_000) continue;
        parts.push(`--- ${folder}/${f} ---\n` + readFileSync(p, "utf8"));
      }
    } catch { /* folder may not exist */ }
  }
  return parts.join("\n\n");
}

// The always-on slice: profile/ is injected into every agent turn regardless of
// query (the agent reaches for everything else via the brain's search_brain tool).
export function profileContext(): string {
  const parts: string[] = [];
  const dir = join(VAULT, "profile");
  try {
    for (const f of readdirSync(dir)) {
      if (!f.endsWith(".md")) continue;
      const p = join(dir, f);
      if (statSync(p).size > 200_000) continue;
      parts.push(`--- profile/${f} ---\n` + readFileSync(p, "utf8"));
    }
  } catch { /* folder may not exist */ }
  return parts.join("\n\n");
}

// Layer 5 seed: every session appends a summary line to daily/.
export function logDaily(line: string) {
  const day = new Date().toISOString().slice(0, 10);
  appendFileSync(join(VAULT, "daily", `${day}.md`), `- ${new Date().toISOString()} ${line}\n`);
}
