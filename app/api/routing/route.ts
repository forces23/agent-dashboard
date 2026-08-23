import { NextRequest, NextResponse } from "next/server";
import { routingCategories, setCategoryModel, setCategoryPin, readRoutingRaw } from "@/lib/bench";
import { readPrices } from "@/lib/pricing";
import { readValidatedJson, routingRequestSchema } from "@/lib/api-contracts";

export const runtime = "nodejs";

// GET /api/routing — every category, what it's set to, and whether it's your
// choice (pinned) or the grader's (auto).
export async function GET() {
  const models = readPrices().models;
  const raw = readRoutingRaw();
  const notes = new Map<string, string>();
  for (const m of raw.matchAll(/^ {2}([a-z][a-z0-9-]*):[\s\S]*?^ {4}note:\s*"([^"]*)"/gm)) notes.set(m[1], m[2]);

  return NextResponse.json({
    categories: routingCategories().map((c) => ({
      ...c,
      note: notes.get(c.category) ?? "",
      name: models[c.model]?.name ?? c.model,
      priceIn: (models[c.model]?.prompt ?? 0) * 1e6,
      priceOut: (models[c.model]?.completion ?? 0) * 1e6,
    })),
  });
}

// POST /api/routing  { category, model?, pin? }
// Setting a model from Settings implies pinning it — otherwise the next 8-hour
// refresh would quietly overwrite the choice, which would be maddening.
export async function POST(req: NextRequest) {
  const parsed = await readValidatedJson(req, routingRequestSchema);
  if (!parsed.ok) return parsed.response;
  const { category, model, pin } = parsed.data;

  if (typeof model === "string" && model) {
    if (!setCategoryModel(category, model, `chosen in Settings · ${new Date().toISOString().slice(0, 10)}`)) {
      return NextResponse.json({ error: "unknown category" }, { status: 404 });
    }
    if (pin !== false) setCategoryPin(category, true);
  }
  if (typeof pin === "boolean" && !model) setCategoryPin(category, pin);

  return NextResponse.json({ ok: true, categories: routingCategories() });
}
