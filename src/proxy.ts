import { type NextRequest, NextResponse } from "next/server";

import { SESSION_COOKIE_NAME } from "@/lib/auth/cookie-name";
import { problemResponse } from "@/lib/errors/problem";
import { failure } from "@/lib/errors/result";

// /api/health is for the Kubernetes probes, which have no session.
const PUBLIC_PATHS = ["/login", "/setup/", "/api/health"];

/**
 * Optimistic check only: no session cookie → /login. Real authentication and
 * authorization happen in the DAL (`src/lib/auth/dal.ts`) on every page, action and route.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p)))
    return NextResponse.next();
  if (request.cookies.has(SESSION_COOKIE_NAME)) return NextResponse.next();
  if (pathname.startsWith("/api/"))
    return problemResponse(failure("unauthenticated"));
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|ico)$).*)",
  ],
};
