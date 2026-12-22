import { AVATAR_COLORS, computeLevelFromXp } from "@/lib/catalog";
import { getTodayKey, getWeekKey } from "@/lib/challenges";
import type {
  ChallengeMetric,
  MatchHistoryEntry,
  PlayerProfile,
} from "@/types/game";

// Bumped to v2 for full global reset (all ranks now derive solely from real Google logins).
const STORAGE_KEY = "repclash_profile_v2";

function randomId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 12)}`;
}

export function createDefaultProfile(): PlayerProfile {
  const today = getTodayKey();
  const week = getWeekKey();
  return {
    playerId: randomId("guest"),
    name: "Athlete",
    avatarColor: AVATAR_COLORS[0],
    avatarUrl: null,
    elo: 1000,
    xp: 0,
    level: 1,
    coins: 0,
    streakDays: 0,
    lastActiveDate: today,
    streakClaims: [],
    streakCycleDay: 1,
    selectedThemeId: "volt",
    unlockedThemeIds: ["volt"],
    selectedTitleId: "challenger",
    unlockedTitleIds: ["challenger"],
    unlockedBadgeIds: [],
    sensitivity: "standard",
    soundEnabled: true,
    emailPrefs: {
      enabled: true,
      streakRisk: true,
      dailyEvents: true,
      missedPoints: true,
    },
    stats: {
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
    },
    dailyDate: today,
    dailyProgress: {},
    weeklyKey: week,
    weeklyProgress: {},
    matchHistory: [],
  };
}

function dayDiff(fromKey: string, toKey: string): number {
  const a = new Date(`${fromKey}T00:00:00`);
  const b = new Date(`${toKey}T00:00:00`);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function refreshTemporalFields(profile: PlayerProfile): PlayerProfile {
  const today = getTodayKey();
  const week = getWeekKey();
  let next = { ...profile };

  if (next.dailyDate !== today) {
    next = {
      ...next,
      dailyDate: today,
      dailyProgress: {},
    };
  }
  if (next.weeklyKey !== week) {
    next = {
      ...next,
      weeklyKey: week,
      weeklyProgress: {},
    };
  }
  if (next.lastActiveDate !== today) {
    const gap = dayDiff(next.lastActiveDate, today);
    if (gap === 1 && next.streakDays > 0) {
      const nextStreak = next.streakDays + 1;
      const nextCycle = (next.streakCycleDay % 7) + 1;
      next = {
        ...next,
        streakDays: nextStreak,
        streakCycleDay: nextCycle,
        lastActiveDate: today,
      };
    } else if (gap > 1) {
      next = {
        ...next,
        streakDays: 0,
        streakCycleDay: 1,
        lastActiveDate: today,
      };
    }
  }
  return next;
}

export function loadProfile(): PlayerProfile {
  if (typeof window === "undefined") return createDefaultProfile();
  try {
    // Clear legacy v1 key so old stats never linger
    window.localStorage.removeItem("repclash_profile_v1");

    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createDefaultProfile();
      saveProfile(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const base = createDefaultProfile();
    const merged: PlayerProfile = {
      ...base,
      ...parsed,
      emailPrefs: { ...base.emailPrefs, ...(parsed.emailPrefs ?? {}) },
      stats: { ...base.stats, ...(parsed.stats ?? {}) },
      dailyProgress: parsed.dailyProgress ?? {},
      weeklyProgress: parsed.weeklyProgress ?? {},
      unlockedThemeIds: parsed.unlockedThemeIds?.length
        ? parsed.unlockedThemeIds
        : ["volt"],
      unlockedTitleIds: parsed.unlockedTitleIds?.length
        ? parsed.unlockedTitleIds
        : ["challenger"],
      unlockedBadgeIds: parsed.unlockedBadgeIds ?? [],
      streakClaims: parsed.streakClaims ?? [],
      matchHistory: (parsed.matchHistory ?? []).slice(0, 40),
    };
    merged.level = computeLevelFromXp(merged.xp).level;
    const refreshed = refreshTemporalFields(merged);
    saveProfile(refreshed);
    return refreshed;
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(profile: PlayerProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota errors
  }
}

export function incrementChallengeMetric(
  progressMap: Record<string, { current: number; claimed: boolean }>,
  challenges: { id: string; metric: ChallengeMetric }[],
  deltas: Partial<Record<ChallengeMetric, number>>,
  maxValues?: Partial<Record<ChallengeMetric, number>>
): Record<string, { current: number; claimed: boolean }> {
  const next = { ...progressMap };
  for (const ch of challenges) {
    const existing = next[ch.id] ?? { current: 0, claimed: false };
    let val = existing.current;
    const add = deltas[ch.metric];
    if (typeof add === "number" && add > 0) {
      val += add;
    }
    const maxVal = maxValues?.[ch.metric];
    if (typeof maxVal === "number" && maxVal > val) {
      val = maxVal;
    }
    if (val !== existing.current || !next[ch.id]) {
      next[ch.id] = { current: val, claimed: existing.claimed };
    }
  }
  return next;
}

export function appendHistory(
  history: MatchHistoryEntry[],
  entry: MatchHistoryEntry
): MatchHistoryEntry[] {
  return [entry, ...history].slice(0, 40);
}
