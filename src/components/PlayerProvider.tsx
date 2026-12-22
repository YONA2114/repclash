"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import confetti from "canvas-confetti";
import {
  ACHIEVEMENT_BADGES,
  ARENA_TITLES,
  computeLevelFromXp,
  MODES,
  SKELETON_THEMES,
} from "@/lib/catalog";
import {
  getDailyChallenges,
  getTodayKey,
  getWeeklyChallenges,
  getWeekKey,
  STREAK_REWARDS,
} from "@/lib/challenges";
import { sfx } from "@/lib/sound";
import {
  appendHistory,
  createDefaultProfile,
  incrementChallengeMetric,
  loadProfile,
  refreshTemporalFields,
  saveProfile,
} from "@/lib/storage";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type {
  ArenaTitle,
  BattleModeId,
  CategoryId,
  MatchHistoryEntry,
  PlayerProfile,
  SensitivityLevel,
  SkeletonTheme,
  ToastItem,
  TrackingSource,
} from "@/types/game";

interface AuthUser {
  id: string;
  email: string | null;
  name: string;
  avatarUrl: string | null;
}

interface RecordTrainingPayload {
  squats: number;
  situps: number;
  perfectReps: number;
  bestCombo: number;
  source: TrackingSource;
  durationSec: number;
}

interface RecordMatchPayload {
  category: CategoryId;
  mode: BattleModeId;
  opponentName: string;
  opponentElo: number;
  opponentIsBot: boolean;
  myScore: number;
  opponentScore: number;
  squats: number;
  situps: number;
  perfectReps: number;
  bestCombo: number;
  avgFormPct: number;
  result: "WIN" | "LOSS" | "DRAW";
  source: TrackingSource;
}

interface MatchRewardSummary {
  coinsEarned: number;
  xpEarned: number;
  eloDelta: number;
  leveledUp: boolean;
  newLevel: number;
  unlockedBadges: string[];
}

interface PlayerContextValue {
  profile: PlayerProfile;
  hydrated: boolean;
  authUser: AuthUser | null;
  authLoading: boolean;
  cloudSyncing: boolean;
  levelInfo: { level: number; currentLevelXp: number; nextLevelXp: number };
  activeTheme: SkeletonTheme;
  activeTitle: ArenaTitle;
  toasts: ToastItem[];
  profileModalOpen: boolean;
  setProfileModalOpen: (open: boolean) => void;
  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
  signInWithGoogle: (nextPath?: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfileBasics: (patch: {
    name?: string;
    avatarColor?: string;
    sensitivity?: SensitivityLevel;
  }) => void;
  toggleSound: () => void;
  recordTrainingSession: (payload: RecordTrainingPayload) => { coins: number; xp: number };
  recordMatchResult: (payload: RecordMatchPayload) => MatchRewardSummary;
  claimChallenge: (id: string, scope: "daily" | "weekly" | "bounty") => boolean;
  claimStreakDay: (day: number) => boolean;
  buyOrEquipTheme: (themeId: string) => { ok: boolean; reason?: string };
  buyOrEquipTitle: (titleId: string) => { ok: boolean; reason?: string };
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

function evaluateNewBadges(p: PlayerProfile): {
  newlyUnlocked: string[];
  bonusCoins: number;
  bonusXp: number;
} {
  const existing = new Set(p.unlockedBadgeIds);
  const newlyUnlocked: string[] = [];
  let bonusCoins = 0;
  let bonusXp = 0;

  const checks: [string, boolean][] = [
    ["first_rep", p.stats.totalReps >= 1],
    ["squat_50", p.stats.totalSquats >= 50],
    ["situp_40", p.stats.totalSitups >= 40],
    ["first_win", p.stats.matchesWon >= 1],
    ["combo_10", p.stats.bestCombo >= 10],
    ["streak_3", p.stats.bestWinStreak >= 3],
    ["hybrid_master", p.stats.hybridMatches >= 2],
    ["century", p.stats.totalReps >= 100],
  ];

  for (const [id, ok] of checks) {
    if (ok && !existing.has(id)) {
      newlyUnlocked.push(id);
      const badge = ACHIEVEMENT_BADGES.find((b) => b.id === id);
      if (badge) {
        bonusCoins += badge.rewardCoins;
        bonusXp += badge.rewardXp;
      }
    }
  }
  return { newlyUnlocked, bonusCoins, bonusXp };
}

function fireCelebration() {
  if (typeof window === "undefined") return;
  try {
    void confetti({
      particleCount: 55,
      spread: 68,
      origin: { y: 0.65 },
      colors: ["#C8FF00", "#00D8FF", "#FFFFFF", "#FACC15"],
    });
  } catch {
    // ignore in constrained contexts
  }
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<PlayerProfile>(() => createDefaultProfile());
  const [hydrated, setHydrated] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const authUserRef = useRef<AuthUser | null>(null);
  useEffect(() => {
    authUserRef.current = authUser;
  }, [authUser]);

  const pushToast = useCallback((toast: Omit<ToastItem, "id">) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const persistToCloud = useCallback(
    async (next: PlayerProfile, newMatch?: MatchHistoryEntry) => {
      if (!authUserRef.current) return;
      setCloudSyncing(true);
      try {
        await fetch("/api/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ profile: next, newMatch }),
        });
      } catch {
        // local state stays intact; retried on next update
      } finally {
        setCloudSyncing(false);
      }
    },
    []
  );

  const syncLeaderboard = useCallback(async (p: PlayerProfile) => {
    if (authUserRef.current) return; // authenticated users sync via /api/profile
    try {
      const titleObj = ARENA_TITLES.find((t) => t.id === p.selectedTitleId);
      await fetch("/api/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerId: p.playerId,
          name: p.name,
          avatarColor: p.avatarColor,
          avatarUrl: p.avatarUrl ?? null,
          title: titleObj?.label ?? "Arena Challenger",
          elo: p.elo,
          wins: p.stats.matchesWon,
          matches: p.stats.matchesPlayed,
          totalSquats: p.stats.totalSquats,
          totalSitups: p.stats.totalSitups,
          totalReps: p.stats.totalReps,
          verifiedCamera: p.stats.cameraVerifiedReps > 0,
        }),
      });
    } catch {
      // non-fatal
    }
  }, []);

  const commit = useCallback(
    (updater: (prev: PlayerProfile) => PlayerProfile, newMatch?: MatchHistoryEntry) => {
      setProfile((prev) => {
        const next = updater(prev);
        if (!authUserRef.current) {
          saveProfile(next);
        } else {
          void persistToCloud(next, newMatch);
        }
        return next;
      });
    },
    [persistToCloud]
  );

  // Hydrate guest profile and load Supabase authenticated session + cloud profile
  useEffect(() => {
    let active = true;
    const guest = loadProfile();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setProfile(guest);
    setHydrated(true);

    async function hydrateAuth() {
      try {
        const res = await fetch("/api/profile", { cache: "no-store" });
        const data = (await res.json()) as {
          authenticated?: boolean;
          user?: AuthUser;
          profile?: PlayerProfile | null;
        };
        if (!active) return;

        if (data.authenticated && data.user) {
          setAuthUser(data.user);
          authUserRef.current = data.user;

          if (data.profile) {
            const refreshed = refreshTemporalFields({
              ...data.profile,
              avatarUrl: data.user.avatarUrl ?? data.profile.avatarUrl,
            });
            setProfile(refreshed);
            // If streak/day rolled over on sign-in, persist updated temporal state
            if (
              refreshed.dailyDate !== data.profile.dailyDate ||
              refreshed.lastActiveDate !== data.profile.lastActiveDate ||
              refreshed.weeklyKey !== data.profile.weeklyKey
            ) {
              void fetch("/api/profile", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ profile: refreshed }),
              });
            }
          } else {
            // First Google sign-in: migrate guest progress into cloud profile
            const migrated: PlayerProfile = refreshTemporalFields({
              ...guest,
              playerId: data.user.id,
              name:
                guest.name && guest.name !== "Athlete"
                  ? guest.name
                  : data.user.name.slice(0, 22),
              avatarUrl: data.user.avatarUrl,
            });
            setProfile(migrated);
            await fetch("/api/profile", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ profile: migrated }),
            });
            pushToast({
              title: "Google Account Connected",
              subtitle: "Your coins, streak & progress are now cloud-synced",
              tone: "volt",
            });
          }
        }
      } catch {
        // remain in guest mode gracefully
      } finally {
        if (active) setAuthLoading(false);
      }
    }

    void hydrateAuth();
    return () => {
      active = false;
    };
  }, [pushToast]);

  const signInWithGoogle = useCallback(async (nextPath = "/") => {
    if (!isSupabaseConfigured()) {
      throw new Error("Supabase environment variables are not configured.");
    }
    const supabase = createClient();
    const safeNext = nextPath.startsWith("/") ? nextPath : "/";
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        queryParams: {
          access_type: "offline",
          prompt: "select_account",
        },
      },
    });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile }),
      }).catch(() => {});
      await fetch("/auth/signout", { method: "POST" });
    } finally {
      setAuthUser(null);
      authUserRef.current = null;
      const freshGuest = loadProfile();
      setProfile(freshGuest);
      pushToast({ title: "Signed out", subtitle: "Switched to local guest mode", tone: "cyan" });
    }
  }, [profile, pushToast]);

  const updateProfileBasics = useCallback(
    (patch: { name?: string; avatarColor?: string; sensitivity?: SensitivityLevel }) => {
      commit((prev) => ({
        ...prev,
        ...(patch.name !== undefined
          ? { name: patch.name.trim().slice(0, 22) || "Athlete" }
          : {}),
        ...(patch.avatarColor ? { avatarColor: patch.avatarColor } : {}),
        ...(patch.sensitivity ? { sensitivity: patch.sensitivity } : {}),
      }));
      pushToast({ title: "Profile updated", tone: "cyan" });
    },
    [commit, pushToast]
  );

  const toggleSound = useCallback(() => {
    commit((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, [commit]);

  const recordTrainingSession = useCallback(
    (payload: RecordTrainingPayload) => {
      const total = payload.squats + payload.situps;
      if (total <= 0) return { coins: 0, xp: 0 };
      const sourceMult = payload.source === "camera" ? 1.2 : 1.0;
      const xp = Math.round((total * 8 + payload.perfectReps * 6) * sourceMult);
      const coins = Math.round((total * 3 + payload.perfectReps * 3) * sourceMult);

      let leveledUp = false;
      let newLevel = 1;
      let newBadges: string[] = [];

      commit((prev) => {
        const today = getTodayKey();
        const week = getWeekKey();
        const dailyDefs = getDailyChallenges(today);
        const weeklyDefs = getWeeklyChallenges(week);
        const nextXp = prev.xp + xp;
        const lvl = computeLevelFromXp(nextXp).level;
        leveledUp = lvl > prev.level;
        newLevel = lvl;

        const nextStats = {
          ...prev.stats,
          totalSquats: prev.stats.totalSquats + payload.squats,
          totalSitups: prev.stats.totalSitups + payload.situps,
          totalReps: prev.stats.totalReps + total,
          totalPerfectReps: prev.stats.totalPerfectReps + payload.perfectReps,
          cameraVerifiedReps:
            prev.stats.cameraVerifiedReps + (payload.source === "camera" ? total : 0),
          bestCombo: Math.max(prev.stats.bestCombo, payload.bestCombo),
          trainingMinutes:
            prev.stats.trainingMinutes + Math.max(1, Math.round(payload.durationSec / 60)),
        };

        const draft: PlayerProfile = {
          ...prev,
          xp: nextXp,
          level: lvl,
          coins: prev.coins + coins,
          stats: nextStats,
          dailyProgress: incrementChallengeMetric(
            prev.dailyProgress,
            dailyDefs,
            {
              squats: payload.squats,
              situps: payload.situps,
              totalReps: total,
              perfectReps: payload.perfectReps,
              cameraVerifiedReps: payload.source === "camera" ? total : 0,
            },
            { bestCombo: payload.bestCombo }
          ),
          weeklyProgress: incrementChallengeMetric(
            prev.weeklyProgress,
            weeklyDefs,
            {
              squats: payload.squats,
              situps: payload.situps,
              totalReps: total,
              perfectReps: payload.perfectReps,
              cameraVerifiedReps: payload.source === "camera" ? total : 0,
            },
            { bestCombo: payload.bestCombo }
          ),
        };

        const badges = evaluateNewBadges(draft);
        newBadges = badges.newlyUnlocked;
        if (badges.newlyUnlocked.length > 0) {
          draft.unlockedBadgeIds = [...draft.unlockedBadgeIds, ...badges.newlyUnlocked];
          draft.coins += badges.bonusCoins;
          draft.xp += badges.bonusXp;
          draft.level = computeLevelFromXp(draft.xp).level;
        }
        return draft;
      });

      if (leveledUp) {
        fireCelebration();
        pushToast({ title: `LEVEL UP · LVL ${newLevel}`, subtitle: "Keep climbing the arena", tone: "volt" });
      }
      if (newBadges.length > 0) {
        const b = ACHIEVEMENT_BADGES.find((x) => x.id === newBadges[0]);
        pushToast({
          title: `Badge Unlocked: ${b?.name ?? newBadges[0]}`,
          subtitle: `+${b?.rewardCoins ?? 0} RepCoins`,
          tone: "gold",
        });
      }
      return { coins, xp };
    },
    [commit, pushToast]
  );

  const recordMatchResult = useCallback(
    (payload: RecordMatchPayload): MatchRewardSummary => {
      const modeMeta = MODES[payload.mode];
      const total = payload.squats + payload.situps;
      const sourceMult = payload.source === "camera" ? 1.2 : 1.0;

      const baseXp = payload.result === "WIN" ? 120 : payload.result === "DRAW" ? 75 : 45;
      const xpEarned = Math.round(
        (baseXp + total * 7 + payload.perfectReps * 5) *
          modeMeta.rewardMultiplier *
          sourceMult
      );
      const baseCoins = payload.result === "WIN" ? 95 : payload.result === "DRAW" ? 55 : 30;
      const coinsEarned = Math.round(
        (baseCoins + total * 2 + payload.perfectReps * 2) *
          modeMeta.rewardMultiplier *
          sourceMult
      );

      const k = payload.mode === "ranked" ? 32 : 12;
      const expected =
        1 / (1 + Math.pow(10, (payload.opponentElo - profile.elo) / 400));
      const actual =
        payload.result === "WIN" ? 1 : payload.result === "DRAW" ? 0.5 : 0;
      const eloDelta = Math.round(k * (actual - expected));

      let leveledUp = false;
      let newLevel = profile.level;
      let unlockedBadges: string[] = [];
      let updatedForSync: PlayerProfile | null = null;

      const historyEntry: MatchHistoryEntry = {
        id: `m_${Date.now()}`,
        timestamp: Date.now(),
        category: payload.category,
        mode: payload.mode,
        opponentName: payload.opponentName,
        opponentIsBot: payload.opponentIsBot,
        myScore: payload.myScore,
        opponentScore: payload.opponentScore,
        squats: payload.squats,
        situps: payload.situps,
        avgFormPct: payload.avgFormPct,
        result: payload.result,
        eloDelta,
        coinsEarned,
        xpEarned,
        source: payload.source,
      };

      commit((prev) => {
        const today = getTodayKey();
        const week = getWeekKey();
        const dailyDefs = getDailyChallenges(today);
        const weeklyDefs = getWeeklyChallenges(week);
        const nextXp = prev.xp + xpEarned;
        const lvl = computeLevelFromXp(nextXp).level;
        leveledUp = lvl > prev.level;
        newLevel = lvl;

        const nextWinStreak =
          payload.result === "WIN" ? prev.stats.winStreak + 1 : 0;

        const nextStats = {
          ...prev.stats,
          totalSquats: prev.stats.totalSquats + payload.squats,
          totalSitups: prev.stats.totalSitups + payload.situps,
          totalReps: prev.stats.totalReps + total,
          totalPerfectReps: prev.stats.totalPerfectReps + payload.perfectReps,
          cameraVerifiedReps:
            prev.stats.cameraVerifiedReps + (payload.source === "camera" ? total : 0),
          matchesPlayed: prev.stats.matchesPlayed + 1,
          matchesWon: prev.stats.matchesWon + (payload.result === "WIN" ? 1 : 0),
          winStreak: nextWinStreak,
          bestWinStreak: Math.max(prev.stats.bestWinStreak, nextWinStreak),
          bestCombo: Math.max(prev.stats.bestCombo, payload.bestCombo),
          hybridMatches:
            prev.stats.hybridMatches + (payload.category === "hybrid" ? 1 : 0),
        };

        const draft: PlayerProfile = {
          ...prev,
          elo: Math.max(500, prev.elo + eloDelta),
          xp: nextXp,
          level: lvl,
          coins: prev.coins + coinsEarned,
          stats: nextStats,
          dailyProgress: incrementChallengeMetric(
            prev.dailyProgress,
            dailyDefs,
            {
              squats: payload.squats,
              situps: payload.situps,
              totalReps: total,
              perfectReps: payload.perfectReps,
              matchesPlayed: 1,
              matchesWon: payload.result === "WIN" ? 1 : 0,
              hybridMatches: payload.category === "hybrid" ? 1 : 0,
              cameraVerifiedReps: payload.source === "camera" ? total : 0,
            },
            { bestCombo: payload.bestCombo }
          ),
          weeklyProgress: incrementChallengeMetric(
            prev.weeklyProgress,
            weeklyDefs,
            {
              squats: payload.squats,
              situps: payload.situps,
              totalReps: total,
              perfectReps: payload.perfectReps,
              matchesPlayed: 1,
              matchesWon: payload.result === "WIN" ? 1 : 0,
              hybridMatches: payload.category === "hybrid" ? 1 : 0,
              cameraVerifiedReps: payload.source === "camera" ? total : 0,
            },
            { bestCombo: payload.bestCombo }
          ),
          matchHistory: appendHistory(prev.matchHistory, historyEntry),
        };

        const badges = evaluateNewBadges(draft);
        unlockedBadges = badges.newlyUnlocked;
        if (badges.newlyUnlocked.length > 0) {
          draft.unlockedBadgeIds = [...draft.unlockedBadgeIds, ...badges.newlyUnlocked];
          draft.coins += badges.bonusCoins;
          draft.xp += badges.bonusXp;
          draft.level = computeLevelFromXp(draft.xp).level;
        }
        updatedForSync = draft;
        return draft;
      }, historyEntry);

      if (payload.result === "WIN" || leveledUp) {
        fireCelebration();
      }
      if (updatedForSync) {
        void syncLeaderboard(updatedForSync);
      }
      return {
        coinsEarned,
        xpEarned,
        eloDelta,
        leveledUp,
        newLevel,
        unlockedBadges,
      };
    },
    [commit, profile.elo, profile.level, syncLeaderboard]
  );

  const claimChallenge = useCallback(
    (id: string, scope: "daily" | "weekly" | "bounty"): boolean => {
      const today = getTodayKey();
      const week = getWeekKey();
      const defs =
        scope === "weekly" ? getWeeklyChallenges(week) : getDailyChallenges(today);
      const def = defs.find((d) => d.id === id);
      if (!def) return false;

      const map =
        scope === "weekly" ? profile.weeklyProgress : profile.dailyProgress;
      const entry = map[id];
      if (!entry || entry.claimed || entry.current < def.target) return false;

      sfx.claim(profile.soundEnabled);
      fireCelebration();
      commit((prev) => {
        const nextXp = prev.xp + def.rewardXp;
        const lvl = computeLevelFromXp(nextXp).level;
        const targetKey = scope === "weekly" ? "weeklyProgress" : "dailyProgress";
        return {
          ...prev,
          xp: nextXp,
          level: lvl,
          coins: prev.coins + def.rewardCoins,
          [targetKey]: {
            ...prev[targetKey],
            [id]: { ...prev[targetKey][id], claimed: true },
          },
        };
      });
      pushToast({
        title: `Claimed: ${def.title}`,
        subtitle: `+${def.rewardCoins} RC · +${def.rewardXp} XP`,
        tone: "gold",
      });
      return true;
    },
    [commit, profile.dailyProgress, profile.soundEnabled, profile.weeklyProgress, pushToast]
  );

  const claimStreakDay = useCallback(
    (day: number): boolean => {
      const reward = STREAK_REWARDS.find((r) => r.day === day);
      if (!reward) return false;
      const claimKey = `${profile.lastActiveDate}:${day}`;
      if (day > profile.streakCycleDay) return false;
      if (profile.streakClaims.some((c) => c.endsWith(`:${day}`))) return false;

      sfx.claim(profile.soundEnabled);
      fireCelebration();
      commit((prev) => {
        const nextXp = prev.xp + reward.xp;
        return {
          ...prev,
          xp: nextXp,
          level: computeLevelFromXp(nextXp).level,
          coins: prev.coins + reward.coins,
          streakClaims: [...prev.streakClaims, claimKey],
        };
      });
      pushToast({
        title: `Streak Day ${day} Claimed`,
        subtitle: `+${reward.coins} RC · +${reward.xp} XP`,
        tone: "volt",
      });
      return true;
    },
    [commit, profile.lastActiveDate, profile.soundEnabled, profile.streakClaims, profile.streakCycleDay, pushToast]
  );

  const buyOrEquipTheme = useCallback(
    (themeId: string) => {
      const theme = SKELETON_THEMES.find((t) => t.id === themeId);
      if (!theme) return { ok: false, reason: "Theme not found" };
      if (profile.unlockedThemeIds.includes(themeId)) {
        commit((prev) => ({ ...prev, selectedThemeId: themeId }));
        pushToast({ title: `Equipped ${theme.name}`, tone: "cyan" });
        return { ok: true };
      }
      if (profile.coins < theme.cost) {
        return { ok: false, reason: "Not enough RepCoins" };
      }
      sfx.claim(profile.soundEnabled);
      commit((prev) => ({
        ...prev,
        coins: prev.coins - theme.cost,
        unlockedThemeIds: [...prev.unlockedThemeIds, themeId],
        selectedThemeId: themeId,
      }));
      pushToast({ title: `Unlocked ${theme.name}`, subtitle: "Active in camera arena", tone: "volt" });
      return { ok: true };
    },
    [commit, profile.coins, profile.soundEnabled, profile.unlockedThemeIds, pushToast]
  );

  const buyOrEquipTitle = useCallback(
    (titleId: string) => {
      const title = ARENA_TITLES.find((t) => t.id === titleId);
      if (!title) return { ok: false, reason: "Title not found" };
      if (profile.unlockedTitleIds.includes(titleId)) {
        commit((prev) => ({ ...prev, selectedTitleId: titleId }));
        pushToast({ title: `Title: ${title.label}`, tone: "cyan" });
        return { ok: true };
      }
      if (profile.coins < title.cost) {
        return { ok: false, reason: "Not enough RepCoins" };
      }
      sfx.claim(profile.soundEnabled);
      commit((prev) => ({
        ...prev,
        coins: prev.coins - title.cost,
        unlockedTitleIds: [...prev.unlockedTitleIds, titleId],
        selectedTitleId: titleId,
      }));
      pushToast({ title: `Unlocked Title: ${title.label}`, tone: "gold" });
      return { ok: true };
    },
    [commit, profile.coins, profile.soundEnabled, profile.unlockedTitleIds, pushToast]
  );

  const levelInfo = useMemo(() => computeLevelFromXp(profile.xp), [profile.xp]);
  const activeTheme = useMemo(
    () =>
      SKELETON_THEMES.find((t) => t.id === profile.selectedThemeId) ??
      SKELETON_THEMES[0],
    [profile.selectedThemeId]
  );
  const activeTitle = useMemo(
    () =>
      ARENA_TITLES.find((t) => t.id === profile.selectedTitleId) ?? ARENA_TITLES[0],
    [profile.selectedTitleId]
  );

  const value = useMemo<PlayerContextValue>(
    () => ({
      profile,
      hydrated,
      authUser,
      authLoading,
      cloudSyncing,
      levelInfo,
      activeTheme,
      activeTitle,
      toasts,
      profileModalOpen,
      setProfileModalOpen,
      pushToast,
      dismissToast,
      signInWithGoogle,
      signOut,
      updateProfileBasics,
      toggleSound,
      recordTrainingSession,
      recordMatchResult,
      claimChallenge,
      claimStreakDay,
      buyOrEquipTheme,
      buyOrEquipTitle,
    }),
    [
      profile,
      hydrated,
      authUser,
      authLoading,
      cloudSyncing,
      levelInfo,
      activeTheme,
      activeTitle,
      toasts,
      profileModalOpen,
      pushToast,
      dismissToast,
      signInWithGoogle,
      signOut,
      updateProfileBasics,
      toggleSound,
      recordTrainingSession,
      recordMatchResult,
      claimChallenge,
      claimStreakDay,
      buyOrEquipTheme,
      buyOrEquipTitle,
    ]
  );

  return (
    <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used inside PlayerProvider");
  return ctx;
}
