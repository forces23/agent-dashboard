import { NextRequest, NextResponse } from "next/server";
import { brainGraph, readNote } from "@/lib/brain";

export const runtime = "nodejs";

// GET /api/brain            → the note graph (cards + edges + backlinks) for the UI
// GET /api/brain?path=<rel> → the full markdown of one note (for the side panel)
export async function GET(req: NextRequest) {
  const path = req.nextUrl.searchParams.get("path");
  if (path) {
    const body = readNote(path);
    if (body == null) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json({ path, body });
  }
  return NextResponse.json(brainGraph());
}
