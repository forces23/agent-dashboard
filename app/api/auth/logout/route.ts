import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/security";

export async function POST() {
  const res = NextResponse.json({ ok: true, authEnabled: !!process.env.AGENT_OS_ACCESS_TOKEN });
  res.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
