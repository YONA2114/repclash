import { NextResponse } from "next/server";
import { getRankInfo } from "@/lib/catalog";
import { createPublicClient, isServerSupabaseConfigured } from "@/lib/supabase/server";
import type { LeaderboardEntry } from "@/types/game";

/**
 * Global Leaderboard — powered strictly by real Google-authenticated players
 * stored in Supabase Postgres (`public.leaderboard_entries`).
 * Uses a cookie-free Supavisor-pooled client so responses cache cleanly on Vercel's CDN.
 */
export async function GET() {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ entries: [], totalPlayers: 0 });
  }

  try {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("leaderboard_entries")
      .select(
        "user_id, name, friend_code, avatar_color, avatar_url, title, elo, wins, matches, total_squats, total_situps, total_pushups, total_reps, verified_camera, updated_at"
      )
      .order("elo", { ascending: false })
      .order("total_reps", { ascending: false })
      .order("updated_at", { ascending: true })
      .limit(100);

    if (error) {
      return NextResponse.json({ entries: [], totalPlayers: 0 });
    }

    const entries: LeaderboardEntry[] = (data ?? []).map((row, index) => ({
      playerId: row.user_id,
      name: row.name,
      friendCode: row.friend_code ?? undefined,
      avatarColor: row.avatar_color,
      avatarUrl: row.avatar_url,
      title: row.title,
      tier: getRankInfo(row.elo).tier,
      globalRank: index + 1,
      elo: row.elo,
      wins: row.wins,
      matches: row.matches,
      totalSquats: row.total_squats,
      totalSitups: row.total_situps,
      totalPushups: row.total_pushups ?? 0,
      totalReps: row.total_reps,
      verifiedCamera: Boolean(row.verified_camera),
      updatedAt: new Date(row.updated_at).getTime(),
    }));

    return NextResponse.json(
      {
        entries,
        totalPlayers: entries.length,
      },
      {
        headers: {
          "Cache-Control": "public, max-age=15, s-maxage=30, stale-while-revalidate=120",
          "CDN-Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
        },
      }
    );
  } catch {
    return NextResponse.json({ entries: [], totalPlayers: 0 });
  }
}

export async function POST() {
  return NextResponse.json(
    { error: "Sign in with Google to sync stats via /api/profile." },
    { status: 405 }
  );
}
