export type ExerciseKind = "squat" | "situp" | "pushup";

export type CategoryId = "squats" | "situps" | "pushups" | "hybrid" | "freeform";

export type BattleModeId = "blitz" | "race" | "endurance" | "ranked" | "private";

export type TrackingSource = "camera" | "demo";

export type SensitivityLevel = "strict" | "standard" | "accessible";

export type BotDifficulty = "rookie" | "athlete" | "apex";

export type RepQuality = "PERFECT" | "GOOD" | "SHALLOW";

export type ExercisePhase = "READY" | "UP" | "DOWN" | "HOLD" | "REP" | "REST";

export type RankTier =
  | "IRON"
  | "BRONZE"
  | "SILVER"
  | "GOLD"
  | "PLATINUM"
  | "EMERALD"
  | "DIAMOND"
  | "MASTER"
  | "APEX";

export interface CategoryMeta {
  id: CategoryId;
  name: string;
  shortName: string;
  tagline: string;
  accent: string;
  accentMuted: string;
  exercises: ExerciseKind[];
  raceTarget: number;
  hybridBlockSize?: number;
  setupTip: string;
}

export interface ModeMeta {
  id: BattleModeId;
  name: string;
  shortName: string;
  tagline: string;
  durationSec: number | null; // null for race/endurance
  isRanked: boolean;
  isPrivate: boolean;
  rewardMultiplier: number;
  rules: string[];
}

export interface SkeletonTheme {
  id: string;
  name: string;
  description: string;
  cost: number;
  boneColor: string;
  jointColor: string;
  activeColor: string;
  glowColor: string;
  previewGradient: string;
}

export interface ArenaTitle {
  id: string;
  label: string;
  description: string;
  cost: number;
  rarity: "COMMON" | "RARE" | "EPIC" | "LEGENDARY";
}

export interface AchievementBadge {
  id: string;
  name: string;
  description: string;
  icon: string;
  requirementLabel: string;
  rewardCoins: number;
  rewardXp: number;
}

export interface NormalizedPoint {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

/**
 * Compact 14-joint pose packet sent to opponents during live battles (no video!).
 * Order: [nose, lShoulder, rShoulder, lElbow, rElbow, lHip, rHip, lKnee, rKnee, lAnkle, rAnkle, midHip, lWrist, rWrist]
 * Each coordinate quantized to 0..1000 integers, or -1 when low-visibility.
 */
export type CompactPosePacket = number[];

export interface PushupBodyStatus {
  handsOk: boolean;
  chestOk: boolean;
  headOk: boolean;
  bodyOk: boolean;
  chestDropPct: number;
  headDropPct: number;
  handDriftPct: number;
  headBobOnly: boolean;
  plankAngleDeg: number;
}

export interface RepEvent {
  exercise: ExerciseKind;
  quality: RepQuality;
  score: number;
  combo: number;
  depthPct: number;
  durationMs: number;
  timestamp: number;
}

export interface PoseEngineSnapshot {
  exercise: ExerciseKind;
  targetExercise: ExerciseKind;
  phase: ExercisePhase;
  angleDeg: number;
  secondaryAngleDeg: number;
  depthPct: number; // 0..100
  bodyVisible: boolean;
  framingMessage: string;
  formCue: string;
  formCueTone: "good" | "warn" | "info";
  squats: number;
  situps: number;
  pushups: number;
  totalReps: number;
  weightedScore: number;
  perfectReps: number;
  goodReps: number;
  shallowReps: number;
  combo: number;
  bestCombo: number;
  avgFormPct: number;
  rpm: number;
  hybridSwitchProgress: number; // 0..hybridBlockSize
  hybridSwitchFlash: boolean;
  lastRep: RepEvent | null;
  compactPose: CompactPosePacket;
  sideDetected: "left" | "right" | "both" | "none";
  pushupTelemetry?: PushupBodyStatus;
}

export interface MatchPlayerState {
  playerId: string;
  name: string;
  avatarColor: string;
  avatarInitials: string;
  title: string;
  elo: number;
  level: number;
  source: TrackingSource;
  isBot: boolean;
  skeletonColor: string;
  squats: number;
  situps: number;
  pushups: number;
  totalReps: number;
  score: number;
  perfectReps: number;
  combo: number;
  avgFormPct: number;
  rpm: number;
  phase: ExercisePhase;
  currentExercise: ExerciseKind;
  depthPct: number;
  compactPose: CompactPosePacket;
  connected: boolean;
  forfeited?: boolean;
  failedEndurance?: boolean;
  lastSeenAt: number;
  lastRepAt: number;
}

export type MatchStatus =
  | "waiting"
  | "matched"
  | "countdown"
  | "active"
  | "finished";

export interface MatchRoom {
  code: string;
  category: CategoryId;
  exercisePool?: CategoryId[]; // multi-exercise pool chosen by players for faster matching
  selectedFromPool?: boolean;  // true when randomly chosen from multiple exercises
  mode: BattleModeId;
  isPrivate: boolean;
  hostId?: string;
  maxPlayers: number;          // 2..4 players
  targetReps: number | null;
  durationSec: number | null;
  status: MatchStatus;
  createdAt: number;
  autoStartAt?: number | null; // for public 4P rooms once >= 2 players join
  startedAt: number | null;
  endsAt: number | null;
  finishedAt: number | null;
  winnerId: string | null;
  winnerIds?: string[];        // supports multi-player ties
  winReason: string | null;
  players: MatchPlayerState[];
  storageBackend: "supabase" | "redis" | "memory";
}

export interface FriendRecord {
  friendshipId: string;
  userId: string;
  name: string;
  friendCode: string;
  avatarUrl?: string | null;
  avatarColor: string;
  title: string;
  elo: number;
  tier: RankTier;
  wins: number;
  matches: number;
  totalReps: number;
  status: "pending" | "accepted";
  direction: "incoming" | "outgoing" | "mutual";
}

export interface RoomInviteRecord {
  id: string;
  roomCode: string;
  fromUserId: string;
  fromName: string;
  fromAvatarColor: string;
  fromAvatarUrl?: string | null;
  categoryLabel: string;
  mode: BattleModeId;
  maxPlayers: number;
  createdAt: string;
  expiresAt: string;
}

export type ChallengeMetric =
  | "squats"
  | "situps"
  | "pushups"
  | "totalReps"
  | "perfectReps"
  | "matchesPlayed"
  | "matchesWon"
  | "hybridMatches"
  | "bestCombo"
  | "cameraVerifiedReps";

export interface ChallengeDefinition {
  id: string;
  scope: "daily" | "weekly" | "bounty";
  title: string;
  description: string;
  metric: ChallengeMetric;
  target: number;
  rewardCoins: number;
  rewardXp: number;
  accent: string;
  categoryHint?: CategoryId;
}

export interface ChallengeProgressEntry {
  current: number;
  claimed: boolean;
}

export interface MatchHistoryEntry {
  id: string;
  timestamp: number;
  category: CategoryId;
  mode: BattleModeId;
  opponentName: string;
  opponentIsBot: boolean;
  myScore: number;
  opponentScore: number;
  squats: number;
  situps: number;
  pushups: number;
  avgFormPct: number;
  result: "WIN" | "LOSS" | "DRAW";
  eloDelta: number;
  coinsEarned: number;
  xpEarned: number;
  source: TrackingSource;
}

export interface PlayerStats {
  totalSquats: number;
  totalSitups: number;
  totalPushups: number;
  totalReps: number;
  totalPerfectReps: number;
  cameraVerifiedReps: number;
  matchesPlayed: number;
  matchesWon: number;
  winStreak: number;
  bestWinStreak: number;
  bestCombo: number;
  hybridMatches: number;
  trainingMinutes: number;
}

export interface EmailPreferences {
  enabled: boolean;
  streakRisk: boolean;
  dailyEvents: boolean;
  missedPoints: boolean;
}

export interface PlayerProfile {
  playerId: string;
  name: string;
  avatarColor: string;
  avatarUrl?: string | null;
  elo: number;
  xp: number;
  level: number;
  coins: number;
  streakDays: number;
  lastActiveDate: string; // YYYY-MM-DD
  streakClaims: string[]; // day indices claimed for current 7-day cycle e.g. "2026-12-22:1"
  streakCycleDay: number; // 1..7
  selectedThemeId: string;
  unlockedThemeIds: string[];
  selectedTitleId: string;
  unlockedTitleIds: string[];
  unlockedBadgeIds: string[];
  sensitivity: SensitivityLevel;
  soundEnabled: boolean;
  emailPrefs: EmailPreferences;
  stats: PlayerStats;
  dailyDate: string;
  dailyProgress: Record<string, ChallengeProgressEntry>;
  weeklyKey: string;
  weeklyProgress: Record<string, ChallengeProgressEntry>;
  matchHistory: MatchHistoryEntry[];
}

export interface LeaderboardEntry {
  playerId: string;
  name: string;
  friendCode?: string;
  avatarColor: string;
  avatarUrl?: string | null;
  title: string;
  tier: RankTier;
  globalRank?: number;
  elo: number;
  wins: number;
  matches: number;
  totalSquats: number;
  totalSitups: number;
  totalPushups: number;
  totalReps: number;
  verifiedCamera: boolean;
  updatedAt: number;
  isCurrentUser?: boolean;
}

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: string;
  title: string;
  subtitle?: string;
  tone: "volt" | "cyan" | "coral" | "gold";
  action?: ToastAction;
}
