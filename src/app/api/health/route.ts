import { NextResponse } from "next/server";
import { getStorageBackend } from "@/lib/server/store";
import { createClient, isServerSupabaseConfigured, SUPABASE_POOLING_MODE } from "@/lib/supabase/server";

export async function GET() {
  const startedAt = Date.now();
  const supabaseConfigured = isServerSupabaseConfigured();
  let dbStatus: "ok" | "degraded" | "unconfigured" = supabaseConfigured ? "ok" : "unconfigured";
  let dbLatencyMs: number | null = null;
  let dbError: string | null = null;

  if (supabaseConfigured) {
    try {
      const dbStart = Date.now();
      const supabase = await createClient();
      const { error } = await supabase
        .from("leaderboard_entries")
        .select("user_id", { count: "exact", head: true });
      dbLatencyMs = Date.now() - dbStart;
      if (error) {
        dbStatus = "degraded";
        dbError = "Database probe failed";
      }
    } catch {
      dbStatus = "degraded";
      dbError = "Database unreachable";
    }
  }

  const healthy = dbStatus !== "degraded";
  const payload = {
    status: healthy ? "ok" : "degraded",
    service: "repclash",
    timestamp: new Date().toISOString(),
    environment: process.env.VERCEL_ENV || process.env.NODE_ENV || "development",
    region: process.env.VERCEL_REGION || "local",
    version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || "local",
    checks: {
      database: {
        status: dbStatus,
        pooling: SUPABASE_POOLING_MODE,
        latencyMs: dbLatencyMs,
        ...(dbError ? { error: dbError } : {}),
      },
      matchmaking: {
        backend: getStorageBackend(),
      },
      email: {
        configured: Boolean(process.env.RESEND_API_KEY),
      },
      webhooks: {
        signingConfigured: Boolean(process.env.RESEND_WEBHOOK_SECRET),
      },
    },
    responseMs: Date.now() - startedAt,
  };

  return NextResponse.json(payload, {
    status: healthy ? 200 : 503,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
