import { NextRequest, NextResponse } from "next/server";

const rateWindowMs = 60_000;
const maxEventsPerWindow = 40;
let windowStart = Date.now();
let windowCount = 0;

/**
 * Lightweight structured error tracking endpoint.
 * Logs sanitized error JSON to Vercel Runtime Logs for alerting/inspection.
 */
export async function POST(req: NextRequest) {
  const now = Date.now();
  if (now - windowStart > rateWindowMs) {
    windowStart = now;
    windowCount = 0;
  }
  windowCount += 1;
  if (windowCount > maxEventsPerWindow) {
    return NextResponse.json({ accepted: false, reason: "rate_limited" }, { status: 429 });
  }

  try {
    const body = (await req.json()) as {
      message?: string;
      source?: string;
      stack?: string;
      route?: string;
      digest?: string;
      severity?: "error" | "warning";
      userAgent?: string;
    };

    const message = String(body.message || "Unknown client error").slice(0, 400);
    const severity = body.severity === "warning" ? "warning" : "error";
    const entry = {
      event: "client.error",
      severity,
      message,
      source: String(body.source || "client").slice(0, 80),
      route: String(body.route || "/").slice(0, 120),
      digest: body.digest ? String(body.digest).slice(0, 64) : undefined,
      stack: body.stack ? String(body.stack).slice(0, 1200) : undefined,
      userAgent: body.userAgent ? String(body.userAgent).slice(0, 180) : undefined,
      region: process.env.VERCEL_REGION || "local",
      version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || "local",
      ts: new Date().toISOString(),
    };

    if (severity === "warning") {
      console.warn(JSON.stringify(entry));
    } else {
      console.error(JSON.stringify(entry));
    }

    return NextResponse.json({ accepted: true });
  } catch {
    return NextResponse.json({ accepted: false }, { status: 400 });
  }
}
