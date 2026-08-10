import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, sessionDigest } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const configured = process.env.AGENT_OS_ACCESS_TOKEN;
  if (!configured) {
    return NextResponse.json({ error: "AGENT_OS_ACCESS_TOKEN is not configured." }, { status: 503 });
  }

  let token = "";
  try {
    const body = await req.json();
    token = typeof body?.token === "string" ? body.token : "";
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const supplied = await sessionDigest(token);
  const expected = await sessionDigest(configured);
  if (!token || supplied !== expected) {
    return NextResponse.json({ error: "Invalid access token." }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, expected, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
