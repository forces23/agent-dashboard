import { NextRequest, NextResponse } from "next/server";
import { accessPolicy, authenticateCredentials, effectiveRequestOrigin, mutationOriginAllowed } from "@/lib/security";

const PUBLIC_PATHS = new Set(["/login", "/api/auth/login"]);

function apiError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function requestOrigin(req: NextRequest): string {
  return effectiveRequestOrigin({
    url: req.url,
    host: req.headers.get("host") ?? undefined,
    forwardedHost: req.headers.get("x-forwarded-host") ?? undefined,
    forwardedProto: req.headers.get("x-forwarded-proto") ?? undefined,
  });
}

export async function middleware(req: NextRequest) {
  if (PUBLIC_PATHS.has(req.nextUrl.pathname)) return NextResponse.next();

  const token = process.env.AGENT_OS_ACCESS_TOKEN;
  const policy = accessPolicy(process.env.NODE_ENV, token);
  if (policy === "disabled") return NextResponse.next();
  if (policy === "misconfigured") {
    return req.nextUrl.pathname.startsWith("/api/")
      ? apiError("AGENT_OS_ACCESS_TOKEN is required in production.", 503)
      : NextResponse.redirect(new URL("/login?setup=1", requestOrigin(req)));
  }

  const authorization = req.headers.get("authorization") ?? undefined;
  const authenticated = await authenticateCredentials({
    authorization,
    cookie: req.headers.get("cookie") ?? undefined,
  }, token);

  if (!authenticated) {
    if (req.nextUrl.pathname.startsWith("/api/")) return apiError("Unauthorized", 401);
    const login = new URL("/login", requestOrigin(req));
    login.searchParams.set("next", `${req.nextUrl.pathname}${req.nextUrl.search}`);
    return NextResponse.redirect(login);
  }

  if (req.nextUrl.pathname.startsWith("/api/") && !mutationOriginAllowed({
    method: req.method,
    url: new URL(req.nextUrl.pathname, requestOrigin(req)).toString(),
    origin: req.headers.get("origin") ?? undefined,
    authorization,
  })) {
    return apiError("Cross-origin mutation rejected", 403);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
