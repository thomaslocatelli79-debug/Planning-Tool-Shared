import { NextResponse, type NextRequest } from "next/server";
import { checkMutatingRequestProvenance } from "@/lib/security/csrf";

/**
 * Protezioni di bordo:
 *
 * 1. Verifica di provenienza (CSRF/Origin/Host) per richieste mutanti.
 * 2. Reindirizzamento al login quando il cookie di sessione e' assente.
 * 3. Security headers (CSP, clickjacking, nosniff, referrer).
 * 4. Controllo ALLOWED_HOSTS e CORS restrittivo se configurati.
 *
 * La verifica reale della sessione resta sempre lato server.
 */

const SESSION_COOKIE = "planner_session";

const PUBLIC_PREFIXES = [
  "/login",
  "/password-dimenticata",
  "/403",
  "/_next",
  "/favicon",
  "/api/health",
];

function isPublic(pathname: string): boolean {
  return PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function parseList(value: string | undefined): string[] {
  if (!value?.trim()) return [];
  return value
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
}

function applySecurityHeaders(response: NextResponse, request: NextRequest): NextResponse {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  response.headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-src 'self' blob:",
      "object-src 'self' blob:",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  );

  if (process.env.ENABLE_HSTS === "true" || process.env.ENABLE_HSTS === "1") {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }

  const corsOrigins = parseList(process.env.CORS_ORIGINS);
  const origin = request.headers.get("origin");
  if (origin && corsOrigins.length > 0) {
    if (corsOrigins.includes(origin.toLowerCase())) {
      response.headers.set("Access-Control-Allow-Origin", origin);
      response.headers.set("Vary", "Origin");
      response.headers.set("Access-Control-Allow-Credentials", "true");
    }
  }

  return response;
}

export function middleware(request: NextRequest) {
  const allowedHosts = parseList(process.env.ALLOWED_HOSTS);
  const host = request.headers.get("host")?.toLowerCase() ?? null;

  if (allowedHosts.length > 0 && host && !allowedHosts.includes(host)) {
    return new NextResponse("Host not allowed.", { status: 400 });
  }

  const provenance = checkMutatingRequestProvenance({
    method: request.method,
    host,
    origin: request.headers.get("origin"),
    referer: request.headers.get("referer"),
    secFetchSite: request.headers.get("sec-fetch-site"),
    allowedHosts,
  });
  if (!provenance.ok) {
    return new NextResponse(
      "Request not allowed: origin not recognised.",
      { status: 403 },
    );
  }

  if (request.method === "OPTIONS") {
    const response = new NextResponse(null, { status: 204 });
    return applySecurityHeaders(response, request);
  }

  const { pathname } = request.nextUrl;
  if (!isPublic(pathname) && !request.cookies.has(SESSION_COOKIE)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    const redirect = NextResponse.redirect(url);
    return applySecurityHeaders(redirect, request);
  }

  return applySecurityHeaders(NextResponse.next(), request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
