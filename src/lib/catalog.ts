import type {
  AchievementBadge,
  ArenaTitle,
  BattleModeId,
  BotDifficulty,
  CategoryId,
  CategoryMeta,
  ModeMeta,
  RankTier,
  SkeletonTheme,
} from "@/types/game";

export const CATEGORIES: Record<CategoryId, CategoryMeta> = {
  squats: {
    id: "squats",
    name: "Lower Body · Squats",
    shortName: "Squats",
    tagline: "Full-depth hip-below-knee tracking with tempo & knee-line scoring.",
    accent: "#C8FF00",
    accentMuted: "rgba(200, 255, 0, 0.14)",
    exercises: ["squat"],
    raceTarget: 25,
    setupTip: "Stand 6–8 ft back, facing the camera or angled 30°. Keep ankles to head visible.",
  },
  situps: {
    id: "situps",
    name: "Core · Sit-Ups",
    shortName: "Sit-Ups",
    tagline: "Side-profile torso crunch angle tracking from floor lock to full rise.",
    accent: "#FF5A36",
    accentMuted: "rgba(255, 90, 54, 0.14)",
    exercises: ["situp"],
    raceTarget: 20,
    setupTip: "Place camera low on your side profile so shoulders, hips, and knees stay in frame.",
  },
  pushups: {
    id: "pushups",
    name: "Upper Body · Push-Ups",
    shortName: "Push-Ups",
    tagline: "Elbow-angle depth tracking from full plank lockout to chest near floor.",
    accent: "#10B981",
    accentMuted: "rgba(16, 185, 129, 0.14)",
    exercises: ["pushup"],
    raceTarget: 20,
    setupTip: "Prop your phone low directly in front of you facing your chest & hands. Keep both hands, elbows, shoulders, and head visible.",
  },
  hybrid: {
    id: "hybrid",
    name: "Hybrid · Iron Circuit",
    shortName: "Hybrid",
    tagline: "Alternating blocks: 10 Squats, 10 Sit-Ups, then 10 Push-Ups with live switch cues.",
    accent: "#00D8FF",
    accentMuted: "rgba(0, 216, 255, 0.14)",
    exercises: ["squat", "situp", "pushup"],
    raceTarget: 30,
    hybridBlockSize: 10,
    setupTip: "Angle camera slightly sideways so standing squats, floor sit-ups, and plank push-ups stay visible.",
  },
  freeform: {
    id: "freeform",
    name: "Mixed · Total Reps",
    shortName: "Mixed",
    tagline: "Squats, sit-ups, and push-ups all count. Alternate moves for combo bonus.",
    accent: "#FACC15",
    accentMuted: "rgba(250, 204, 21, 0.14)",
    exercises: ["squat", "situp", "pushup"],
    raceTarget: 30,
    setupTip: "Mix disciplines freely — switching between movements multiplies your battle score.",
  },
};

export const CATEGORY_LIST: CategoryMeta[] = [
  CATEGORIES.squats,
  CATEGORIES.situps,
  CATEGORIES.pushups,
  CATEGORIES.hybrid,
  CATEGORIES.freeform,
];

export const MODES: Record<BattleModeId, ModeMeta> = {
  blitz: {
    id: "blitz",
    name: "60s Blitz",
    shortName: "60s Blitz",
    tagline: "High-octane 60-second sprint. Highest form-weighted score takes the win.",
    durationSec: 60,
    isRanked: false,
    isPrivate: false,
    rewardMultiplier: 1.0,
    rules: [
      "60-second countdown clock",
      "PERFECT depth reps grant +25% bonus score",
      "Live combo streak multiplies consecutive clean reps",
    ],
  },
  race: {
    id: "race",
    name: "Target Race",
    shortName: "Race",
    tagline: "First athlete to reach the category rep target wins instantly.",
    durationSec: null,
    isRanked: false,
    isPrivate: false,
    rewardMultiplier: 1.15,
    rules: [
      "25 Squats / 20 Sit-Ups / 20 Push-Ups / 30 Hybrid or Mixed",
      "Real-time lead meter shows exact rep gap",
      "Shallow reps do not increment the target race counter",
    ],
  },
  endurance: {
    id: "endurance",
    name: "Endurance Clash",
    shortName: "Endurance",
    tagline: "Survive an accelerating pace clock. Miss the beat and you are eliminated.",
    durationSec: null,
    isRanked: false,
    isPrivate: false,
    rewardMultiplier: 1.3,
    rules: [
      "Starts with 6.5s allowed per rep",
      "Pace window shrinks every 15s down to 2.2s",
      "Last athlete standing claims the Endurance bonus",
    ],
  },
  ranked: {
    id: "ranked",
    name: "Ranked Duel",
    shortName: "Ranked",
    tagline: "90-second competitive ELO showdown with tier progression & season rewards.",
    durationSec: 90,
    isRanked: true,
    isPrivate: false,
    rewardMultiplier: 1.5,
    rules: [
      "90-second competitive battle",
      "ELO adjusts based on opponent tier and win/loss",
      "Verified Camera runs award +20% bonus XP & coins",
    ],
  },
  private: {
    id: "private",
    name: "Private Room",
    shortName: "Room",
    tagline: "Generate a 6-character code and duel friends live in any category.",
    durationSec: 60,
    isRanked: false,
    isPrivate: true,
    rewardMultiplier: 1.0,
    rules: [
      "Share room code or one-click invite link",
      "Supports real cross-device live rep & skeleton sync",
      "60s Blitz format by default",
    ],
  },
};

export const MODE_LIST: ModeMeta[] = [
  MODES.blitz,
  MODES.race,
  MODES.endurance,
  MODES.ranked,
  MODES.private,
];

export interface RankTierMeta {
  tier: RankTier;
  minElo: number;
  color: string;
  bg: string;
  eloMultiplier: number;
  perks: string;
}

export const RANK_TIERS: RankTierMeta[] = [
  { tier: "APEX", minElo: 2650, color: "#FF5A36", bg: "rgba(255, 90, 54, 0.16)", eloMultiplier: 2.5, perks: "Apex League · 2.5x ELO wins" },
  { tier: "MASTER", minElo: 2300, color: "#F43F5E", bg: "rgba(244, 63, 94, 0.16)", eloMultiplier: 2.15, perks: "Master League · 2.15x ELO wins" },
  { tier: "DIAMOND", minElo: 2000, color: "#00D8FF", bg: "rgba(0, 216, 255, 0.16)", eloMultiplier: 1.9, perks: "Diamond League · 1.9x ELO wins" },
  { tier: "EMERALD", minElo: 1750, color: "#10B981", bg: "rgba(16, 185, 129, 0.16)", eloMultiplier: 1.7, perks: "Emerald League · 1.7x ELO wins" },
  { tier: "PLATINUM", minElo: 1525, color: "#A78BFA", bg: "rgba(167, 139, 250, 0.16)", eloMultiplier: 1.5, perks: "Platinum League · 1.5x ELO wins" },
  { tier: "GOLD", minElo: 1325, color: "#FACC15", bg: "rgba(250, 204, 21, 0.16)", eloMultiplier: 1.35, perks: "Gold League · 1.35x ELO wins" },
  { tier: "SILVER", minElo: 1150, color: "#CBD5E1", bg: "rgba(203, 213, 225, 0.16)", eloMultiplier: 1.2, perks: "Silver League · 1.2x ELO wins" },
  { tier: "BRONZE", minElo: 1000, color: "#CD7F32", bg: "rgba(205, 127, 50, 0.16)", eloMultiplier: 1.1, perks: "Bronze League · 1.1x ELO wins" },
  { tier: "IRON", minElo: 0, color: "#94A3B8", bg: "rgba(148, 163, 184, 0.16)", eloMultiplier: 1.0, perks: "Starter League · 1.0x ELO wins" },
];

export function getRankInfo(elo: number): RankTierMeta {
  return RANK_TIERS.find((t) => elo >= t.minElo) ?? RANK_TIERS[RANK_TIERS.length - 1];
}

export function getNextRankInfo(elo: number): RankTierMeta | null {
  const idx = RANK_TIERS.findIndex((t) => elo >= t.minElo);
  if (idx <= 0) return null; // already APEX
  return RANK_TIERS[idx - 1];
}

/**
 * Computes ELO change scaled directly by the athlete's current Rank tier multiplier.
 * Higher ranks earn noticeably more ELO per victory, draws grant small positive progression,
 * and losses are bounded so climbing stays motivating across all modes.
 */
export function computeEloDelta(params: {
  playerElo: number;
  opponentElo: number;
  mode: BattleModeId;
  result: "WIN" | "LOSS" | "DRAW";
  avgFormPct: number;
  source: "camera" | "demo";
}): number {
  const rank = getRankInfo(params.playerElo);
  const expected =
    1 / (1 + Math.pow(10, (params.opponentElo - params.playerElo) / 400));
  const modeWinWeight =
    params.mode === "ranked"
      ? 1.6
      : params.mode === "endurance"
        ? 1.25
        : params.mode === "race"
          ? 1.1
          : 1.0;

  if (params.result === "WIN") {
    const base = (24 + (1 - expected) * 14) * modeWinWeight * rank.eloMultiplier;
    const formBonus = params.avgFormPct >= 80 ? 3 : 0;
    const camBonus = params.source === "camera" ? 4 : 0;
    return Math.round(base + formBonus + camBonus);
  }
  if (params.result === "DRAW") {
    return Math.max(2, Math.round(6 * modeWinWeight * rank.eloMultiplier * 0.65));
  }
  const lossWeight = params.mode === "ranked" ? 1.25 : 0.85;
  return -Math.round(Math.max(8, (10 + expected * 10) * lossWeight));
}

export const SKELETON_THEMES: SkeletonTheme[] = [
  {
    id: "volt",
    name: "Volt Kinetic",
    description: "Signature high-contrast athletic lime overlay.",
    cost: 0,
    boneColor: "#C8FF00",
    jointColor: "#FFFFFF",
    activeColor: "#00D8FF",
    glowColor: "rgba(200, 255, 0, 0.55)",
    previewGradient: "linear-gradient(135deg, #C8FF00 0%, #6CE500 100%)",
  },
  {
    id: "cyan",
    name: "Cryo Telemetry",
    description: "Glacier-blue motion capture rig lines.",
    cost: 250,
    boneColor: "#00D8FF",
    jointColor: "#E0F9FF",
    activeColor: "#C8FF00",
    glowColor: "rgba(0, 216, 255, 0.55)",
    previewGradient: "linear-gradient(135deg, #00D8FF 0%, #0284C7 100%)",
  },
  {
    id: "coral",
    name: "Solar Flare",
    description: "Blazing rival-grade coral & ember joints.",
    cost: 400,
    boneColor: "#FF5A36",
    jointColor: "#FFE4DC",
    activeColor: "#FACC15",
    glowColor: "rgba(255, 90, 54, 0.55)",
    previewGradient: "linear-gradient(135deg, #FF5A36 0%, #F97316 100%)",
  },
  {
    id: "gold",
    name: "Apex Gold",
    description: "Championship metallic gold tracking harness.",
    cost: 750,
    boneColor: "#FACC15",
    jointColor: "#FFFBEB",
    activeColor: "#FFFFFF",
    glowColor: "rgba(250, 204, 21, 0.6)",
    previewGradient: "linear-gradient(135deg, #FDE047 0%, #CA8A04 100%)",
  },
  {
    id: "emerald",
    name: "Bio Pulse",
    description: "Neon emerald endurance monitor styling.",
    cost: 600,
    boneColor: "#10B981",
    jointColor: "#ECFDF5",
    activeColor: "#34D399",
    glowColor: "rgba(16, 185, 129, 0.55)",
    previewGradient: "linear-gradient(135deg, #34D399 0%, #059669 100%)",
  },
  {
    id: "phantom",
    name: "Ghost Carbon",
    description: "Minimalist titanium white pro broadcast rig.",
    cost: 900,
    boneColor: "#F4F4F5",
    jointColor: "#C8FF00",
    activeColor: "#00D8FF",
    glowColor: "rgba(244, 244, 245, 0.45)",
    previewGradient: "linear-gradient(135deg, #FFFFFF 0%, #71717A 100%)",
  },
];

export const ARENA_TITLES: ArenaTitle[] = [
  { id: "challenger", label: "Arena Challenger", description: "Default fighter title.", cost: 0, rarity: "COMMON" },
  { id: "squat_hound", label: "Depth Specialist", description: "For athletes who never cut a rep high.", cost: 200, rarity: "COMMON" },
  { id: "core_engine", label: "Core Engine", description: "Unrelenting sit-up endurance.", cost: 350, rarity: "RARE" },
  { id: "tempo_killer", label: "Tempo Killer", description: "High-RPM sprint dominator.", cost: 500, rarity: "RARE" },
  { id: "iron_hybrid", label: "Iron Circuit", description: "Master of squats & core transitions.", cost: 700, rarity: "EPIC" },
  { id: "unbroken", label: "Unbroken", description: "Relentless grit under endurance pressure.", cost: 1100, rarity: "LEGENDARY" },
];

export const ACHIEVEMENT_BADGES: AchievementBadge[] = [
  {
    id: "first_rep",
    name: "First Lock",
    description: "Complete your very first tracked rep.",
    icon: "Zap",
    requirementLabel: "1 total rep",
    rewardCoins: 50,
    rewardXp: 60,
  },
  {
    id: "squat_50",
    name: "Quad Forge",
    description: "Log 50 verified squats across any mode.",
    icon: "Activity",
    requirementLabel: "50 squats",
    rewardCoins: 150,
    rewardXp: 180,
  },
  {
    id: "situp_40",
    name: "Iron Core",
    description: "Log 40 verified sit-ups across any mode.",
    icon: "Flame",
    requirementLabel: "40 sit-ups",
    rewardCoins: 150,
    rewardXp: 180,
  },
  {
    id: "pushup_40",
    name: "Iron Chest",
    description: "Log 40 verified push-ups across any mode.",
    icon: "Shield",
    requirementLabel: "40 push-ups",
    rewardCoins: 150,
    rewardXp: 180,
  },
  {
    id: "first_win",
    name: "First Clash",
    description: "Win your first arena battle.",
    icon: "Trophy",
    requirementLabel: "1 battle win",
    rewardCoins: 120,
    rewardXp: 150,
  },
  {
    id: "combo_10",
    name: "Clean Flow",
    description: "Hit a 10-rep consecutive clean combo.",
    icon: "Sparkles",
    requirementLabel: "10 combo",
    rewardCoins: 200,
    rewardXp: 220,
  },
  {
    id: "streak_3",
    name: "Momentum",
    description: "Win 3 battles in a row.",
    icon: "Swords",
    requirementLabel: "3 win streak",
    rewardCoins: 250,
    rewardXp: 260,
  },
  {
    id: "hybrid_master",
    name: "Dual Threat",
    description: "Finish 2 Hybrid Iron Circuit battles.",
    icon: "Layers",
    requirementLabel: "2 hybrid matches",
    rewardCoins: 220,
    rewardXp: 240,
  },
  {
    id: "century",
    name: "Century Club",
    description: "Hit 100 lifetime reps inside REPCLASH.",
    icon: "Crown",
    requirementLabel: "100 total reps",
    rewardCoins: 350,
    rewardXp: 400,
  },
];

export const AVATAR_COLORS = [
  "#C8FF00",
  "#00D8FF",
  "#FF5A36",
  "#FACC15",
  "#10B981",
  "#A78BFA",
  "#F43F5E",
  "#38BDF8",
];

export const BOT_ROSTER: Record<
  BotDifficulty,
  {
    names: string[];
    eloRange: [number, number];
    squatSecPerRep: [number, number];
    situpSecPerRep: [number, number];
    pushupSecPerRep: [number, number];
    perfectRate: number;
    avatarColor: string;
    title: string;
  }
> = {
  rookie: {
    names: ["NovaFit AI", "PulseBot R1", "Stride AI"],
    eloRange: [960, 1080],
    squatSecPerRep: [2.8, 3.8],
    situpSecPerRep: [3.2, 4.3],
    pushupSecPerRep: [2.9, 3.9],
    perfectRate: 0.45,
    avatarColor: "#00D8FF",
    title: "Rookie AI",
  },
  athlete: {
    names: ["Kinetix AI", "VeloCore AI", "AeroRep AI"],
    eloRange: [1180, 1360],
    squatSecPerRep: [2.0, 2.75],
    situpSecPerRep: [2.4, 3.2],
    pushupSecPerRep: [2.1, 2.85],
    perfectRate: 0.68,
    avatarColor: "#FF5A36",
    title: "Athlete AI",
  },
  apex: {
    names: ["TitanX AI", "ApexDrive AI", "CipherRep AI"],
    eloRange: [1520, 1780],
    squatSecPerRep: [1.55, 2.15],
    situpSecPerRep: [1.85, 2.45],
    pushupSecPerRep: [1.6, 2.2],
    perfectRate: 0.84,
    avatarColor: "#FACC15",
    title: "Apex AI",
  },
};

export function getXpForNextLevel(level: number): number {
  return Math.round(200 + (level - 1) * 140 + Math.pow(level - 1, 1.45) * 40);
}

export function computeLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
} {
  let level = 1;
  let remaining = Math.max(0, Math.floor(xp));
  while (remaining >= getXpForNextLevel(level)) {
    remaining -= getXpForNextLevel(level);
    level += 1;
  }
  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: getXpForNextLevel(level),
  };
}

export function getInitials(name: string): string {
  const cleaned = name.trim().replace(/\s+/g, " ");
  if (!cleaned) return "RC";
  const parts = cleaned.split(" ");
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function getFriendCode(userId: string): string {
  const hex = userId.replace(/-/g, "").slice(0, 8).toUpperCase();
  return `RC-${hex}`;
}
