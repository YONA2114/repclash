import { NextRequest, NextResponse } from "next/server";
import { getRankInfo } from "@/lib/catalog";
import { getLeaderboardEntries, upsertLeaderboardEntry } from "@/lib/server/store";
import { createClient, isServerSupabaseConfigured } from "@/lib/supabase/server";
import type { LeaderboardEntry } from "@/types/game";

export async function GET() {
  const baseEntries = await getLeaderboardEntries();
  const merged = new Map<string, LeaderboardEntry>();
  for (const e of baseEntries) {
    merged.set(e.playerId, e);
  }

  if (isServerSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from("leaderboard_entries")
        .select("*")
        .order("elo", { ascending: false })
        .order("total_reps", { ascending: false })
        .limit(50);

      if (data) {
        for (const row of data) {
          merged.set(row.user_id, {
            playerId: row.user_id,
            name: row.name,
            avatarColor: row.avatar_color,
            avatarUrl: row.avatar_url,
            title: row.title,
            tier: getRankInfo(row.elo).tier,
            elo: row.elo,
            wins: row.wins,
            matches: row.matches,
            totalSquats: row.total_squats,
            totalSitups: row.total_situps,
            totalReps: row.total_reps,
            verifiedCamera: Boolean(row.verified_camera),
            updatedAt: new Date(row.updated_at).getTime(),
          });
        }
      }
    } catch {
      // fall back cleanly to seeded/memory entries
    }
  }

  const entries = Array.from(merged.values()).sort(
    (a, b) => b.elo - a.elo || b.totalReps - a.totalReps
  );
  return NextResponse.json({ entries });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      playerId?: string;
      name?: string;
      avatarColor?: string;
      avatarUrl?: string | null;
      title?: string;
      elo?: number;
      wins?: number;
      matches?: number;
      totalSquats?: number;
      totalSitups?: number;
      totalReps?: number;
      verifiedCamera?: boolean;
    };
    if (!body.playerId || !body.name) {
      return NextResponse.json({ error: "Missing player info" }, { status: 400 });
    }
    const entries = await upsertLeaderboardEntry({
      playerId: body.playerId.slice(0, 48),
      name: body.name.trim().slice(0, 22),
      avatarColor: body.avatarColor || "#C8FF00",
      avatarUrl: body.avatarUrl ?? null,
      title: (body.title || "Arena Challenger").slice(0, 28),
      elo: Math.max(400, Math.min(3500, Math.round(body.elo ?? 1120))),
      wins: Math.max(0, Math.round(body.wins ?? 0)),
      matches: Math.max(0, Math.round(body.matches ?? 0)),
      totalSquats: Math.max(0, Math.round(body.totalSquats ?? 0)),
      totalSitups: Math.max(0, Math.round(body.totalSitups ?? 0)),
      totalReps: Math.max(0, Math.round(body.totalReps ?? 0)),
      verifiedCamera: Boolean(body.verifiedCamera),
    });
    return NextResponse.json({ entries });
  } catch {
    return NextResponse.json({ error: "Failed to update leaderboard" }, { status: 500 });
  }
}
