import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/**
 * REPCLASH queries Supabase Postgres over PostgREST HTTP, which is automatically
 * pooled server-side by Supabase Supavisor (preventing serverless connection exhaustion).
 * If a direct Postgres driver (pg/Prisma) is ever introduced, use the Supavisor
 * transaction pooler URI on port 6543 with ?pgbouncer=true.
 */
export const SUPABASE_POOLING_MODE = "supavisor-http" as const;

export function isServerSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );
}

/**
 * Cookie-free pooled client for public cacheable reads (e.g. Global Leaderboard)
 * so responses can be cached cleanly on the Vercel Edge CDN without Vary: Cookie.
 */
export function createPublicClient() {
  return createSupabaseJsClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }
  );
}

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from a Server Component; proxy.ts handles cookie refresh.
          }
        },
      },
    }
  );
}
