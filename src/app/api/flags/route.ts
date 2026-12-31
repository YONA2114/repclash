import { NextResponse } from "next/server";
import { getAppFlags } from "@/lib/flags";
import { createClient, isServerSupabaseConfigured } from "@/lib/supabase/server";

export async function GET() {
  let userId: string | undefined;
  if (isServerSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getClaims();
      userId = data?.claims?.sub ?? undefined;
    } catch {
      // evaluate anonymous flags cleanly
    }
  }

  const result = await getAppFlags(userId);
  return NextResponse.json(
    {
      flags: result.flags,
      source: result.source,
    },
    {
      headers: {
        "Cache-Control": "private, max-age=30, stale-while-revalidate=60",
      },
    }
  );
}
