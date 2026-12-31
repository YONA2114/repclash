import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit } from "@/lib/security/rateLimit";
import { updateSession } from "@/lib/supabase/proxy";

const BLOCKED_PREFIXES = [
  "/admin",
  "/api/admin",
  "/wp-admin",
  "/wp-login",
  "/phpmyadmin",
  "/.env",
  "/.git",
];

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim().slice(0, 64);
  return req.headers.get("x-real-ip")?.trim().slice(0, 64) || "unknown";
}

function getRateRule(pathname: string): { bucket: string; limit: number; windowMs: number } | null {
  if (pathname === "/login" || pathname.startsWith("/auth/callback")) {
    return { bucket: "auth", limit: 30, windowMs: 60_000 };
  }
  if (pathname.startsWith("/api/notifications/test")) {
    return { bucket: "email_test", limit: 8, windowMs: 60_000 };
  }
  if (pathname.startsWith("/api/telemetry/error")) {
    return { bucket: "telemetry", limit: 30, windowMs: 60_000 };
  }
  if (pathname.startsWith("/api/friends")) {
    return { bucket: "friends", limit: 45, windowMs: 60_000 };
  }
  if (pathname.startsWith("/api/matchmaking/state")) {
    // Active 4P battles push up to ~2.5 req/s per player; keep generous ceiling
    return { bucket: "mm_state", limit: 240, windowMs: 60_000 };
  }
  if (pathname.startsWith("/api/matchmaking/")) {
    return { bucket: "mm_lobby", limit: 45, windowMs: 60_000 };
  }
  return null;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const lower = pathname.toLowerCase();

  // Block unconfigured admin panels and common exploit probes immediately
  if (BLOCKED_PREFIXES.some((prefix) => lower === prefix || lower.startsWith(`${prefix}/`))) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  // Enforce per-IP sliding-window rate limits on auth, email, social, and API endpoints
  const rule = getRateRule(lower);
  if (rule) {
    const ip = getClientIp(request);
    const result = checkRateLimit(`${rule.bucket}:${ip}`, rule.limit, rule.windowMs);
    if (!result.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down and try again shortly." },
        {
          status: 429,
          headers: {
            "Retry-After": String(result.retryAfterSec),
            "X-RateLimit-Limit": String(result.limit),
            "X-RateLimit-Remaining": "0",
            "Cache-Control": "no-store",
          },
        }
      );
    }
  }

  return await updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
