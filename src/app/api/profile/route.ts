import { NextRequest, NextResponse } from "next/server";
import { ARENA_TITLES, computeLevelFromXp, getFriendCode } from "@/lib/catalog";
import { getTodayKey, getWeekKey } from "@/lib/challenges";
import {
  sanitizeCallsign,
  sanitizeHexColor,
  sanitizeHttpsUrl,
} from "@/lib/security/validate";
import { createClient, isServerSupabaseConfigured } from "@/lib/supabase/server";
import type { MatchHistoryEntry, PlayerProfile } from "@/types/game";

interface ProfileRow {
  user_id: string;
  display_name: string;
  email: string | null;
  avatar_url: string | null;
  avatar_color: string;
  elo: number;
  xp: number;
  level: number;
  coins: number;
  streak_days: number;
  last_active_date: string;
  streak_claims: string[];
  streak_cycle_day: number;
  selected_theme_id: string;
  unlocked_theme_ids: string[];
  selected_title_id: string;
  unlocked_title_ids: string[];
  unlocked_badge_ids: string[];
  sensitivity: "strict" | "standard" | "accessible";
  sound_enabled: boolean;
  email_notifications_enabled: boolean | null;
  notify_streak_risk: boolean | null;
  notify_daily_events: boolean | null;
  notify_missed_points: boolean | null;
  stats: PlayerProfile["stats"];
  daily_date: string;
  daily_progress: PlayerProfile["dailyProgress"];
  weekly_key: string;
  weekly_progress: PlayerProfile["weeklyProgress"];
}

interface MatchRow {
  id: string;
  played_at: number;
  category: MatchHistoryEntry["category"];
  mode: MatchHistoryEntry["mode"];
  opponent_name: string;
  opponent_is_bot: boolean;
  my_score: number;
  opponent_score: number;
  squats: number;
  situps: number;
  pushups: number | null;
  avg_form_pct: number;
  result: MatchHistoryEntry["result"];
  elo_delta: number;
  coins_earned: number;
  xp_earned: number;
  source: MatchHistoryEntry["source"];
}

function mapRowToProfile(row: ProfileRow, history: MatchRow[]): PlayerProfile {
  const defaultStats: PlayerProfile["stats"] = {
    totalSquats: 0,
    totalSitups: 0,
    totalPushups: 0,
    totalReps: 0,
    totalPerfectReps: 0,
    cameraVerifiedReps: 0,
    matchesPlayed: 0,
    matchesWon: 0,
    winStreak: 0,
    bestWinStreak: 0,
    bestCombo: 0,
    hybridMatches: 0,
    trainingMinutes: 0,
  };
  return {
    playerId: row.user_id,
    name: row.display_name,
    avatarUrl: row.avatar_url,
    avatarColor: row.avatar_color,
    elo: row.elo,
    xp: row.xp,
    level: computeLevelFromXp(row.xp).level,
    coins: row.coins,
    streakDays: row.streak_days,
    lastActiveDate: row.last_active_date,
    streakClaims: Array.isArray(row.streak_claims) ? row.streak_claims : [],
    streakCycleDay: row.streak_cycle_day,
    selectedThemeId: row.selected_theme_id,
    unlockedThemeIds:
      Array.isArray(row.unlocked_theme_ids) && row.unlocked_theme_ids.length
        ? row.unlocked_theme_ids
        : ["volt"],
    selectedTitleId: row.selected_title_id,
    unlockedTitleIds:
      Array.isArray(row.unlocked_title_ids) && row.unlocked_title_ids.length
        ? row.unlocked_title_ids
        : ["challenger"],
    unlockedBadgeIds: Array.isArray(row.unlocked_badge_ids)
      ? row.unlocked_badge_ids
      : [],
    sensitivity: row.sensitivity,
    soundEnabled: row.sound_enabled,
    emailPrefs: {
      enabled: row.email_notifications_enabled !== false,
      streakRisk: row.notify_streak_risk !== false,
      dailyEvents: row.notify_daily_events !== false,
      missedPoints: row.notify_missed_points !== false,
    },
    stats: { ...defaultStats, ...(row.stats ?? {}) },
    dailyDate: row.daily_date,
    dailyProgress: row.daily_progress ?? {},
    weeklyKey: row.weekly_key,
    weeklyProgress: row.weekly_progress ?? {},
    matchHistory: history.map((m) => ({
      id: m.id,
      timestamp: Number(m.played_at),
      category: m.category,
      mode: m.mode,
      opponentName: m.opponent_name,
      opponentIsBot: m.opponent_is_bot,
      myScore: m.my_score,
      opponentScore: m.opponent_score,
      squats: m.squats,
      situps: m.situps,
      pushups: m.pushups ?? 0,
      avgFormPct: m.avg_form_pct,
      result: m.result,
      eloDelta: m.elo_delta,
      coinsEarned: m.coins_earned,
      xpEarned: m.xp_earned,
      source: m.source,
    })),
  };
}

async function computeGlobalRank(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
): Promise<{ globalRank: number | null; totalPlayers: number }> {
  const { data } = await supabase
    .from("leaderboard_entries")
    .select("user_id")
    .order("elo", { ascending: false })
    .order("total_reps", { ascending: false })
    .order("updated_at", { ascending: true });

  if (!data || data.length === 0) {
    return { globalRank: null, totalPlayers: 0 };
  }
  const idx = data.findIndex((row) => row.user_id === userId);
  return {
    globalRank: idx >= 0 ? idx + 1 : null,
    totalPlayers: data.length,
  };
}

export async function GET() {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ authenticated: false, profile: null });
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) {
    return NextResponse.json({ authenticated: false, profile: null });
  }

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;

  const [{ data: profileRow }, { data: historyRows }, rankInfo] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("match_history")
        .select("*")
        .eq("user_id", userId)
        .order("played_at", { ascending: false })
        .limit(40),
      computeGlobalRank(supabase, userId),
    ]);

  const authUser = {
    id: userId,
    email: user?.email ?? null,
    name:
      (user?.user_metadata?.full_name as string | undefined) ||
      (user?.user_metadata?.name as string | undefined) ||
      user?.email?.split("@")[0] ||
      "Athlete",
    avatarUrl:
      (user?.user_metadata?.avatar_url as string | undefined) ||
      (user?.user_metadata?.picture as string | undefined) ||
      null,
  };

  return NextResponse.json({
    authenticated: true,
    user: authUser,
    profile: profileRow
      ? mapRowToProfile(
          profileRow as ProfileRow,
          (historyRows as MatchRow[]) ?? []
        )
      : null,
    globalRank: rankInfo.globalRank,
    totalPlayers: rankInfo.totalPlayers,
    emailConfigured: Boolean(process.env.RESEND_API_KEY),
  });
}

export async function PUT(req: NextRequest) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ error: "Auth not configured" }, { status: 503 });
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: userData } = await supabase.auth.getUser();
  const verifiedEmail = userData.user?.email ?? null;

  try {
    const body = (await req.json()) as {
      profile?: PlayerProfile;
      newMatch?: MatchHistoryEntry;
    };
    const p = body.profile;
    if (!p) {
      return NextResponse.json(
        { error: "Missing profile payload" },
        { status: 400 }
      );
    }

    const safeName = sanitizeCallsign(p.name);
    const safeColor = sanitizeHexColor(p.avatarColor);
    const safeElo = Math.max(400, Math.min(4000, Math.round(p.elo || 1000)));
    const safeXp = Math.max(0, Math.round(p.xp || 0));
    const safeCoins = Math.max(0, Math.round(p.coins || 0));
    const safeLevel = computeLevelFromXp(safeXp).level;
    const safeSensitivity =
      p.sensitivity === "strict" || p.sensitivity === "accessible"
        ? p.sensitivity
        : "standard";
    const safeAvatarUrl = sanitizeHttpsUrl(p.avatarUrl);

    const { error: profileError } = await supabase.from("profiles").upsert(
      {
        user_id: userId,
        display_name: safeName,
        email: verifiedEmail,
        avatar_url: safeAvatarUrl,
        avatar_color: safeColor,
        elo: safeElo,
        xp: safeXp,
        level: safeLevel,
        coins: safeCoins,
        streak_days: Math.max(0, Math.round(p.streakDays || 0)),
        last_active_date: p.lastActiveDate || getTodayKey(),
        streak_claims: Array.isArray(p.streakClaims)
          ? p.streakClaims.slice(-30)
          : [],
        streak_cycle_day: Math.max(
          1,
          Math.min(7, Math.round(p.streakCycleDay || 1))
        ),
        selected_theme_id: p.selectedThemeId || "volt",
        unlocked_theme_ids: Array.isArray(p.unlockedThemeIds)
          ? p.unlockedThemeIds
          : ["volt"],
        selected_title_id: p.selectedTitleId || "challenger",
        unlocked_title_ids: Array.isArray(p.unlockedTitleIds)
          ? p.unlockedTitleIds
          : ["challenger"],
        unlocked_badge_ids: Array.isArray(p.unlockedBadgeIds)
          ? p.unlockedBadgeIds
          : [],
        sensitivity: safeSensitivity,
        sound_enabled: p.soundEnabled !== false,
        email_notifications_enabled: p.emailPrefs?.enabled !== false,
        notify_streak_risk: p.emailPrefs?.streakRisk !== false,
        notify_daily_events: p.emailPrefs?.dailyEvents !== false,
        notify_missed_points: p.emailPrefs?.missedPoints !== false,
        stats: p.stats ?? {},
        daily_date: p.dailyDate || getTodayKey(),
        daily_progress: p.dailyProgress ?? {},
        weekly_key: p.weeklyKey || getWeekKey(),
        weekly_progress: p.weeklyProgress ?? {},
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    if (profileError) {
      console.error(JSON.stringify({ event: "profile.save_failed", code: profileError.code }));
      return NextResponse.json(
        { error: "Unable to save profile right now." },
        { status: 500 }
      );
    }

    const matchesToInsert = body.newMatch
      ? [body.newMatch]
      : (p.matchHistory ?? []).slice(0, 20);

    if (matchesToInsert.length > 0) {
      await supabase.from("match_history").upsert(
        matchesToInsert.map((m) => ({
          id: m.id.slice(0, 64),
          user_id: userId,
          played_at: Math.round(m.timestamp),
          category: m.category,
          mode: m.mode,
          opponent_name: (m.opponentName || "Opponent").slice(0, 30),
          opponent_is_bot: Boolean(m.opponentIsBot),
          my_score: Math.max(0, Math.round(m.myScore || 0)),
          opponent_score: Math.max(0, Math.round(m.opponentScore || 0)),
          squats: Math.max(0, Math.round(m.squats || 0)),
          situps: Math.max(0, Math.round(m.situps || 0)),
          pushups: Math.max(0, Math.round(m.pushups || 0)),
          avg_form_pct: Math.max(0, Math.min(100, Math.round(m.avgFormPct || 0))),
          result:
            m.result === "WIN" || m.result === "DRAW" ? m.result : "LOSS",
          elo_delta: Math.round(m.eloDelta || 0),
          coins_earned: Math.max(0, Math.round(m.coinsEarned || 0)),
          xp_earned: Math.max(0, Math.round(m.xpEarned || 0)),
          source: m.source === "camera" ? "camera" : "demo",
        })),
        { onConflict: "user_id,id" }
      );
    }

    const titleObj = ARENA_TITLES.find((t) => t.id === p.selectedTitleId);
    await supabase.from("leaderboard_entries").upsert(
      {
        user_id: userId,
        name: safeName,
        friend_code: getFriendCode(userId),
        avatar_color: safeColor,
        avatar_url: safeAvatarUrl,
        title: titleObj?.label ?? "Arena Challenger",
        elo: safeElo,
        wins: Math.max(0, Math.round(p.stats?.matchesWon || 0)),
        matches: Math.max(0, Math.round(p.stats?.matchesPlayed || 0)),
        total_squats: Math.max(0, Math.round(p.stats?.totalSquats || 0)),
        total_situps: Math.max(0, Math.round(p.stats?.totalSitups || 0)),
        total_pushups: Math.max(0, Math.round(p.stats?.totalPushups || 0)),
        total_reps: Math.max(0, Math.round(p.stats?.totalReps || 0)),
        verified_camera: (p.stats?.cameraVerifiedReps ?? 0) > 0,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    const rankInfo = await computeGlobalRank(supabase, userId);
    return NextResponse.json({
      ok: true,
      friendCode: getFriendCode(userId),
      globalRank: rankInfo.globalRank,
      totalPlayers: rankInfo.totalPlayers,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to save profile" },
      { status: 500 }
    );
  }
}
