import type { ChallengeDefinition } from "@/types/game";

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getWeekKey(date = new Date()): string {
  const copy = new Date(date.getTime());
  copy.setHours(0, 0, 0, 0);
  const day = (copy.getDay() + 6) % 7; // Monday = 0
  copy.setDate(copy.getDate() - day);
  return getTodayKey(copy);
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const DAILY_POOL: Omit<ChallengeDefinition, "id" | "scope">[] = [
  {
    title: "Quad Ignition",
    description: "Complete 20 tracked squats in any arena or training session.",
    metric: "squats",
    target: 20,
    rewardCoins: 120,
    rewardXp: 150,
    accent: "#C8FF00",
    categoryHint: "squats",
  },
  {
    title: "Core Lockdown",
    description: "Complete 15 tracked sit-ups with clean torso drive.",
    metric: "situps",
    target: 15,
    rewardCoins: 130,
    rewardXp: 160,
    accent: "#FF5A36",
    categoryHint: "situps",
  },
  {
    title: "Chest Surge",
    description: "Complete 15 tracked push-ups with full elbow lockout.",
    metric: "pushups",
    target: 15,
    rewardCoins: 130,
    rewardXp: 160,
    accent: "#10B981",
    categoryHint: "pushups",
  },
  {
    title: "Precision Form",
    description: "Score 10 PERFECT-depth reps across any movement.",
    metric: "perfectReps",
    target: 10,
    rewardCoins: 160,
    rewardXp: 190,
    accent: "#00D8FF",
    categoryHint: "freeform",
  },
  {
    title: "Step Into The Ring",
    description: "Finish 2 online or AI challenger battles today.",
    metric: "matchesPlayed",
    target: 2,
    rewardCoins: 140,
    rewardXp: 170,
    accent: "#FACC15",
    categoryHint: "squats",
  },
  {
    title: "Claim The Crown",
    description: "Win 1 battle in any online mode or Ranked Duel.",
    metric: "matchesWon",
    target: 1,
    rewardCoins: 175,
    rewardXp: 210,
    accent: "#C8FF00",
    categoryHint: "squats",
  },
  {
    title: "Combo Surge",
    description: "Build a clean rep combo streak of 8 or higher.",
    metric: "bestCombo",
    target: 8,
    rewardCoins: 150,
    rewardXp: 180,
    accent: "#00D8FF",
    categoryHint: "freeform",
  },
  {
    title: "Hybrid Grit",
    description: "Complete 1 Hybrid Iron Circuit match.",
    metric: "hybridMatches",
    target: 1,
    rewardCoins: 165,
    rewardXp: 200,
    accent: "#00D8FF",
    categoryHint: "hybrid",
  },
];

export function getDailyChallenges(dateKey = getTodayKey()): ChallengeDefinition[] {
  const seed = hashSeed(`repclash-daily-${dateKey}`);
  const indices = new Set<number>();
  // Guarantee squat, sit-up, or push-up variety every day
  indices.add(seed % 3);
  let cursor = seed >>> 0;
  let attempts = 0;
  while (indices.size < 4 && attempts < 64) {
    cursor = (Math.imul(cursor ^ 0x9e3779b9, 1664525) + 1013904223) >>> 0;
    indices.add(cursor % DAILY_POOL.length);
    attempts += 1;
  }
  // Bounded fallback ensures termination on every possible date seed
  for (let i = 0; i < DAILY_POOL.length && indices.size < 4; i++) {
    indices.add((seed + i) % DAILY_POOL.length);
  }
  const picks = Array.from(indices).map((idx, i) => ({
    ...DAILY_POOL[idx],
    id: `d-${dateKey}-${i}`,
    scope: "daily" as const,
  }));

  const bounty: ChallengeDefinition = {
    id: `b-${dateKey}`,
    scope: "bounty",
    title: "Daily Grand Bounty",
    description: "Log 45 combined squats, sit-ups, and push-ups before midnight reset.",
    metric: "totalReps",
    target: 45,
    rewardCoins: 320,
    rewardXp: 400,
    accent: "#FACC15",
    categoryHint: "freeform",
  };

  return [...picks, bounty];
}

export function getWeeklyChallenges(weekKey = getWeekKey()): ChallengeDefinition[] {
  return [
    {
      id: `w-${weekKey}-0`,
      scope: "weekly",
      title: "Volume Athlete",
      description: "Complete 150 total reps across squats, sit-ups, and push-ups this week.",
      metric: "totalReps",
      target: 150,
      rewardCoins: 550,
      rewardXp: 700,
      accent: "#C8FF00",
    },
    {
      id: `w-${weekKey}-1`,
      scope: "weekly",
      title: "Arena Contender",
      description: "Win 5 head-to-head battles in any mode.",
      metric: "matchesWon",
      target: 5,
      rewardCoins: 650,
      rewardXp: 820,
      accent: "#FF5A36",
    },
    {
      id: `w-${weekKey}-2`,
      scope: "weekly",
      title: "Verified Motion",
      description: "Log 40 reps using live AI camera tracking.",
      metric: "cameraVerifiedReps",
      target: 40,
      rewardCoins: 750,
      rewardXp: 950,
      accent: "#00D8FF",
    },
  ];
}

export const STREAK_REWARDS = [
  { day: 1, coins: 40, xp: 50, label: "Day 1" },
  { day: 2, coins: 65, xp: 75, label: "Day 2" },
  { day: 3, coins: 95, xp: 110, label: "Day 3" },
  { day: 4, coins: 125, xp: 140, label: "Day 4" },
  { day: 5, coins: 165, xp: 185, label: "Day 5" },
  { day: 6, coins: 220, xp: 240, label: "Day 6" },
  { day: 7, coins: 400, xp: 500, label: "Day 7 Chest" },
];

export function getCountdownToMidnight(now = new Date()): string {
  const tomorrow = new Date(now);
  tomorrow.setHours(24, 0, 0, 0);
  const diff = Math.max(0, tomorrow.getTime() - now.getTime());
  const h = Math.floor(diff / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
