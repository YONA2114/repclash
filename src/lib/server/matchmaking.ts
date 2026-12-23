import { BOT_ROSTER, CATEGORIES, getInitials, MODES } from "@/lib/catalog";
import { quantizeCompactPose, synthesizePose } from "@/lib/pose/math";
import {
  createRoomRecord,
  findMatchingOpenRoom,
  getRoom,
  getStorageBackend,
  joinRoomPlayerAtomic,
  patchPlayerStateAtomic,
  removeQueueCode,
  removeWaitingPlayerAtomic,
  updateRoomMetaAtomic,
  type PlayerStatePatch,
} from "@/lib/server/store";
import type {
  BattleModeId,
  BotDifficulty,
  CategoryId,
  ExerciseKind,
  MatchPlayerState,
  MatchRoom,
  TrackingSource,
} from "@/types/game";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRoomCode(): string {
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export function normalizeCategoryPool(
  categories?: CategoryId[],
  fallback?: CategoryId
): CategoryId[] {
  const valid = (categories ?? []).filter((c): c is CategoryId =>
    Boolean(c && CATEGORIES[c])
  );
  const unique = Array.from(new Set(valid));
  if (unique.length > 0) return unique;
  if (fallback && CATEGORIES[fallback]) return [fallback];
  return ["squats"];
}

function pickRandomCategory(pool: CategoryId[]): CategoryId {
  return pool[Math.floor(Math.random() * pool.length)] ?? "squats";
}

function queueBucketKey(mode: BattleModeId, maxPlayers: number): string {
  return `${mode}:${maxPlayers}`;
}

export interface PlayerJoinInput {
  playerId: string;
  name: string;
  avatarColor?: string;
  title?: string;
  elo?: number;
  level?: number;
  source?: TrackingSource;
  skeletonColor?: string;
}

export function createPlayerState(
  input: PlayerJoinInput,
  category: CategoryId
): MatchPlayerState {
  const safeName = (input.name || "Athlete").trim().slice(0, 22) || "Athlete";
  const now = Date.now();
  return {
    playerId: input.playerId.slice(0, 48),
    name: safeName,
    avatarColor: input.avatarColor || "#C8FF00",
    avatarInitials: getInitials(safeName),
    title: (input.title || "Arena Challenger").slice(0, 28),
    elo: Math.max(400, Math.min(4000, Math.round(input.elo ?? 1000))),
    level: Math.max(1, Math.min(200, Math.round(input.level ?? 1))),
    source: input.source === "camera" ? "camera" : "demo",
    isBot: false,
    skeletonColor: input.skeletonColor || "#C8FF00",
    squats: 0,
    situps: 0,
    pushups: 0,
    totalReps: 0,
    score: 0,
    perfectReps: 0,
    combo: 0,
    avgFormPct: 100,
    rpm: 0,
    phase: "READY",
    currentExercise:
      category === "situps" ? "situp" : category === "pushups" ? "pushup" : "squat",
    depthPct: 0,
    compactPose: [],
    connected: true,
    lastSeenAt: now,
    lastRepAt: now,
  };
}

export function createBotPlayer(
  category: CategoryId,
  difficulty: BotDifficulty = "athlete",
  takenNames: Set<string> = new Set()
): MatchPlayerState {
  const spec = BOT_ROSTER[difficulty] ?? BOT_ROSTER.athlete;
  const available = spec.names.filter((n) => !takenNames.has(n));
  const name =
    available.length > 0
      ? available[Math.floor(Math.random() * available.length)]
      : `${spec.names[0]} #${takenNames.size + 1}`;
  const elo =
    spec.eloRange[0] +
    Math.round(Math.random() * (spec.eloRange[1] - spec.eloRange[0]));
  const now = Date.now();
  const initialExercise: ExerciseKind =
    category === "situps" ? "situp" : category === "pushups" ? "pushup" : "squat";
  return {
    playerId: `bot_${difficulty}_${Math.random().toString(36).slice(2, 8)}`,
    name,
    avatarColor: spec.avatarColor,
    avatarInitials: "AI",
    title: spec.title,
    elo,
    level: difficulty === "apex" ? 28 : difficulty === "athlete" ? 14 : 5,
    source: "demo",
    isBot: true,
    skeletonColor: spec.avatarColor,
    squats: 0,
    situps: 0,
    pushups: 0,
    totalReps: 0,
    score: 0,
    perfectReps: 0,
    combo: 0,
    avgFormPct: Math.round(spec.perfectRate * 100 + 8),
    rpm: 0,
    phase: "READY",
    currentExercise: initialExercise,
    depthPct: 0,
    compactPose: quantizeCompactPose(synthesizePose(initialExercise, 0)),
    connected: true,
    lastSeenAt: now,
    lastRepAt: now,
  };
}

function getBotDifficultyFromId(playerId: string): BotDifficulty {
  if (playerId.startsWith("bot_apex_")) return "apex";
  if (playerId.startsWith("bot_rookie_")) return "rookie";
  return "athlete";
}

function startCountdown(room: MatchRoom, now: number): void {
  const pool = normalizeCategoryPool(room.exercisePool, room.category);
  const chosen =
    pool.length > 1 ? pickRandomCategory(pool) : pool[0];
  room.category = chosen;
  room.selectedFromPool = room.selectedFromPool || pool.length > 1;
  room.targetReps = room.mode === "race" ? CATEGORIES[chosen].raceTarget : null;
  room.status = "countdown";
  room.autoStartAt = null;
  room.startedAt = now + 4000;
  room.endsAt = room.durationSec ? room.startedAt + room.durationSec * 1000 : null;
  for (const p of room.players) {
    p.currentExercise =
      chosen === "situps" ? "situp" : chosen === "pushups" ? "pushup" : "squat";
    p.lastRepAt = room.startedAt;
  }
}

export function advanceRoomState(room: MatchRoom, now = Date.now()): MatchRoom {
  const maxP = Math.max(2, Math.min(4, room.maxPlayers || 2));
  room.maxPlayers = maxP;

  if (room.status === "waiting") {
    if (room.players.length >= maxP) {
      startCountdown(room, now);
    } else if (
      room.autoStartAt &&
      now >= room.autoStartAt &&
      room.players.length >= 2
    ) {
      startCountdown(room, now);
    }
  }

  if (room.status === "countdown" && room.startedAt && now >= room.startedAt) {
    room.status = "active";
  }

  // Handle forfeits in countdown or active (2P ends immediately; 3-4P eliminates until <= 1 remains)
  if (room.status === "countdown" || room.status === "active") {
    const activeSurvivors = room.players.filter((p) => !p.forfeited && !p.failedEndurance);
    if (room.players.length >= 2 && room.players.some((p) => p.forfeited)) {
      if (activeSurvivors.length === 1) {
        finishRoom(
          room,
          activeSurvivors[0].playerId,
          room.players.length === 2 ? "Opponent forfeited" : "Last athlete standing",
          now
        );
        return room;
      }
      if (activeSurvivors.length === 0) {
        finishRoom(room, null, "Tie match — all forfeited", now, []);
        return room;
      }
    }
  }

  if (room.status === "active" && room.startedAt) {
    const elapsedSec = Math.max(0, (now - room.startedAt) / 1000);

    // Deterministic progression for AI challengers
    for (const p of room.players) {
      if (!p.isBot || p.forfeited || p.failedEndurance) continue;
      const diff = getBotDifficultyFromId(p.playerId);
      const spec = BOT_ROSTER[diff];
      const baseSec =
        room.category === "situps"
          ? (spec.situpSecPerRep[0] + spec.situpSecPerRep[1]) / 2
          : room.category === "pushups"
            ? (spec.pushupSecPerRep[0] + spec.pushupSecPerRep[1]) / 2
            : (spec.squatSecPerRep[0] + spec.squatSecPerRep[1]) / 2;

      const seedShift = (p.elo % 17) * 0.13 + p.name.length * 0.21;
      const effectiveInterval = baseSec * (1 + Math.sin(elapsedSec * 0.18 + seedShift) * 0.08);
      const totalRepsFloat = elapsedSec / effectiveInterval;
      const completedReps = Math.floor(totalRepsFloat);
      const frac = totalRepsFloat - completedReps;

      let squats = 0;
      let situps = 0;
      let pushups = 0;
      let currentEx: ExerciseKind = "squat";
      if (room.category === "squats") {
        squats = completedReps;
        currentEx = "squat";
      } else if (room.category === "situps") {
        situps = completedReps;
        currentEx = "situp";
      } else if (room.category === "pushups") {
        pushups = completedReps;
        currentEx = "pushup";
      } else if (room.category === "hybrid") {
        const block = CATEGORIES.hybrid.hybridBlockSize ?? 10;
        const fullCycles = Math.floor(completedReps / (block * 3));
        const rem = completedReps % (block * 3);
        squats = fullCycles * block + Math.min(rem, block);
        situps = fullCycles * block + Math.max(0, Math.min(rem - block, block));
        pushups = fullCycles * block + Math.max(0, rem - block * 2);
        currentEx = rem < block ? "squat" : rem < block * 2 ? "situp" : "pushup";
      } else {
        const fullCycles = Math.floor(completedReps / 15);
        const rem = completedReps % 15;
        squats = fullCycles * 5 + Math.min(rem, 5);
        situps = fullCycles * 5 + Math.max(0, Math.min(rem - 5, 5));
        pushups = fullCycles * 5 + Math.max(0, rem - 10);
        currentEx = rem < 5 ? "squat" : rem < 10 ? "situp" : "pushup";
      }

      const perfectReps = Math.floor(completedReps * spec.perfectRate);
      const goodReps = completedReps - perfectReps;
      const combo = completedReps;
      const score = Math.round(
        (perfectReps * 125 + goodReps * 100) * (1 + Math.min(0.45, Math.floor(combo / 4) * 0.1))
      );

      const depthWave = Math.pow(Math.sin(frac * Math.PI), 1.35);
      p.squats = squats;
      p.situps = situps;
      p.pushups = pushups;
      p.totalReps = completedReps;
      p.perfectReps = perfectReps;
      p.combo = combo;
      p.score = score;
      p.avgFormPct = Math.round(Math.min(99, 78 + spec.perfectRate * 20));
      p.rpm = Math.round(60 / effectiveInterval);
      p.currentExercise = currentEx;
      p.depthPct = Math.round(depthWave * 100);
      p.phase = frac > 0.88 ? "REP" : depthWave > 0.72 ? "HOLD" : depthWave > 0.2 ? "DOWN" : "UP";
      p.compactPose = quantizeCompactPose(synthesizePose(currentEx, depthWave));
      p.lastSeenAt = now;
      if (completedReps > 0) p.lastRepAt = now - Math.round(frac * effectiveInterval * 1000);
    }

    // Endurance elimination (multi-player safe)
    if (room.mode === "endurance") {
      for (const p of room.players) {
        if (!p.isBot || p.failedEndurance) continue;
        const diff = getBotDifficultyFromId(p.playerId);
        const cap = diff === "rookie" ? 72 : diff === "athlete" ? 118 : 175;
        if (elapsedSec >= cap) {
          p.failedEndurance = true;
        }
      }
      const survivors = room.players.filter((p) => !p.failedEndurance && !p.forfeited);
      if (room.players.length >= 2 && survivors.length === 0) {
        finishRoom(room, null, "Tie match — all missed pace clock", now, []);
        return room;
      }
      if (room.players.length >= 2 && survivors.length === 1) {
        finishRoom(room, survivors[0].playerId, "Outlasted opponent pace", now);
        return room;
      }
    }

    // Target race completion
    if (room.mode === "race" && room.targetReps) {
      const hitters = room.players
        .filter((p) => !p.forfeited && p.totalReps >= (room.targetReps ?? 999))
        .sort((a, b) => b.totalReps - a.totalReps || b.score - a.score);
      if (hitters.length > 0) {
        const top = hitters[0];
        const tied = hitters.filter(
          (p) => p.totalReps === top.totalReps && p.score === top.score
        );
        if (tied.length >= 2) {
          finishRoom(
            room,
            null,
            `Tie match — ${tied.length} athletes hit ${room.targetReps} reps`,
            now,
            tied.map((p) => p.playerId)
          );
        } else {
          finishRoom(room, top.playerId, `Reached ${room.targetReps} reps first`, now);
        }
        return room;
      }
    }

    // Timed battle end
    if (room.endsAt && now >= room.endsAt) {
      const contenders = room.players.filter((p) => !p.forfeited);
      const sorted = [...(contenders.length ? contenders : room.players)].sort(
        (a, b) => b.score - a.score || b.totalReps - a.totalReps
      );
      if (sorted.length === 0) {
        finishRoom(room, null, "Tie match — no scores", now, []);
      } else {
        const top = sorted[0];
        const tied = sorted.filter(
          (p) => p.score === top.score && p.totalReps === top.totalReps
        );
        if (tied.length >= 2) {
          finishRoom(
            room,
            null,
            `Tie match — equal score`,
            now,
            tied.map((p) => p.playerId)
          );
        } else {
          finishRoom(room, top.playerId, "Time expired", now);
        }
      }
    }
  }

  return room;
}

export function finishRoom(
  room: MatchRoom,
  winnerId: string | null,
  reason: string,
  now = Date.now(),
  winnerIds?: string[]
): void {
  if (room.status === "finished") return;
  room.status = "finished";
  room.finishedAt = now;
  room.winnerId = winnerId;
  room.winnerIds = winnerIds ?? (winnerId ? [winnerId] : []);
  room.winReason = reason;
}

export async function createOrJoinQueue(
  categories: CategoryId[],
  mode: BattleModeId,
  maxPlayers: number,
  player: PlayerJoinInput
): Promise<{ room: MatchRoom; matched: boolean }> {
  const pool = normalizeCategoryPool(categories);
  const clampedMax = Math.max(2, Math.min(4, Math.round(maxPlayers || 2)));
  const bucket = queueBucketKey(mode, clampedMax);
  const match = await findMatchingOpenRoom(bucket, pool, player.playerId);

  if (match) {
    const prevPoolLen = (match.room.exercisePool ?? [match.room.category]).length;
    const joinRes = await joinRoomPlayerAtomic(
      match.room.code,
      createPlayerState(player, match.room.category),
      match.room.maxPlayers || clampedMax
    );

    if (joinRes.room && !joinRes.error) {
      const existing = joinRes.room;
      const roomPool =
        existing.exercisePool && existing.exercisePool.length > 0
          ? existing.exercisePool
          : [existing.category];
      const overlap = roomPool.filter((c) => pool.includes(c));
      const effectivePool = overlap.length > 0 ? overlap : match.overlap;
      existing.exercisePool = effectivePool;
      existing.category = pickRandomCategory(effectivePool);
      existing.selectedFromPool = prevPoolLen > 1 || pool.length > 1;

      const now = Date.now();
      let clearBucket = false;
      let initExercise: ExerciseKind | undefined;
      let initLastRepAt: number | undefined;

      if (existing.status === "waiting" && existing.players.length >= existing.maxPlayers) {
        clearBucket = true;
        await removeQueueCode(bucket, existing.code);
        startCountdown(existing, now);
        initExercise =
          existing.category === "situps"
            ? "situp"
            : existing.category === "pushups"
              ? "pushup"
              : "squat";
        initLastRepAt = existing.startedAt ?? now;
      } else if (
        existing.status === "waiting" &&
        existing.maxPlayers > 2 &&
        existing.players.length >= 2 &&
        !existing.autoStartAt
      ) {
        existing.autoStartAt = now + 15_000;
      }

      const prevStatus = existing.status;
      advanceRoomState(existing, now);
      const saved = await updateRoomMetaAtomic(existing, {
        clearBucket: clearBucket || existing.status !== prevStatus || existing.status !== "waiting",
        initExercise,
        initLastRepAt,
      });
      return { room: saved, matched: true };
    }
  }

  const code = generateRoomCode();
  const initialCategory = pickRandomCategory(pool);
  const modeMeta = MODES[mode];
  const room: MatchRoom = {
    code,
    category: initialCategory,
    exercisePool: pool,
    selectedFromPool: pool.length > 1,
    mode,
    isPrivate: false,
    hostId: player.playerId.slice(0, 48),
    maxPlayers: clampedMax,
    targetReps: mode === "race" ? CATEGORIES[initialCategory].raceTarget : null,
    durationSec: modeMeta.durationSec,
    status: "waiting",
    createdAt: Date.now(),
    autoStartAt: null,
    startedAt: null,
    endsAt: null,
    finishedAt: null,
    winnerId: null,
    winnerIds: [],
    winReason: null,
    players: [createPlayerState(player, initialCategory)],
    storageBackend: getStorageBackend(),
  };
  const saved = await createRoomRecord(room, bucket);
  return { room: saved, matched: false };
}

export async function createPrivateRoom(
  categories: CategoryId[],
  mode: BattleModeId,
  maxPlayers: number,
  player: PlayerJoinInput
): Promise<MatchRoom> {
  const pool = normalizeCategoryPool(categories);
  const initialCategory = pickRandomCategory(pool);
  const effectiveMode: BattleModeId = mode === "private" ? "blitz" : mode;
  const clampedMax = Math.max(2, Math.min(4, Math.round(maxPlayers || 4)));
  const modeMeta = MODES[effectiveMode];
  const room: MatchRoom = {
    code: generateRoomCode(),
    category: initialCategory,
    exercisePool: pool,
    selectedFromPool: pool.length > 1,
    mode: effectiveMode,
    isPrivate: true,
    hostId: player.playerId.slice(0, 48),
    maxPlayers: clampedMax,
    targetReps: effectiveMode === "race" ? CATEGORIES[initialCategory].raceTarget : null,
    durationSec: effectiveMode === "blitz" || effectiveMode === "ranked" ? modeMeta.durationSec ?? 60 : modeMeta.durationSec,
    status: "waiting",
    createdAt: Date.now(),
    autoStartAt: null,
    startedAt: null,
    endsAt: null,
    finishedAt: null,
    winnerId: null,
    winnerIds: [],
    winReason: null,
    players: [createPlayerState(player, initialCategory)],
    storageBackend: getStorageBackend(),
  };
  return await createRoomRecord(room, null);
}

export async function joinWaitingRoom(
  code: string,
  player: PlayerJoinInput
): Promise<{ room: MatchRoom | null; error?: "NOT_FOUND" | "STARTED" | "FULL" }> {
  const current = await getRoom(code);
  if (!current) return { room: null, error: "NOT_FOUND" };
  const maxP = Math.max(2, Math.min(4, current.maxPlayers || 2));
  const joinRes = await joinRoomPlayerAtomic(
    current.code,
    createPlayerState(player, current.category),
    maxP
  );
  if (joinRes.error || !joinRes.room) return joinRes;

  const room = joinRes.room;
  const prevStatus = room.status;
  const now = Date.now();
  advanceRoomState(room, now);
  const startedNow = prevStatus === "waiting" && room.status === "countdown";
  const bots = room.players.filter((p) => p.isBot);
  const updated =
    room.status !== prevStatus || bots.length > 0
      ? await updateRoomMetaAtomic(room, {
          clearBucket: room.status !== "waiting",
          bots: bots.length > 0 ? bots : undefined,
          initExercise: startedNow
            ? room.category === "situps"
              ? "situp"
              : room.category === "pushups"
                ? "pushup"
                : "squat"
            : undefined,
          initLastRepAt: startedNow ? room.startedAt ?? now : undefined,
        })
      : room;
  return { room: updated };
}

export async function getRoomAndAdvance(
  code: string,
  now = Date.now()
): Promise<MatchRoom | null> {
  const room = await getRoom(code);
  if (!room) return null;
  const prevStatus = room.status;
  advanceRoomState(room, now);
  const bots = room.players.filter((p) => p.isBot);
  if (room.status !== prevStatus || (room.status === "active" && bots.length > 0)) {
    const startedNow = prevStatus === "waiting" && room.status === "countdown";
    return await updateRoomMetaAtomic(room, {
      clearBucket: room.status !== "waiting",
      bots: bots.length > 0 ? bots : undefined,
      initExercise: startedNow
        ? room.category === "situps"
          ? "situp"
          : room.category === "pushups"
            ? "pushup"
            : "squat"
        : undefined,
      initLastRepAt: startedNow ? room.startedAt ?? now : undefined,
    });
  }
  return room;
}

export async function syncPlayerStateAndAdvance(
  code: string,
  playerId: string,
  patch: PlayerStatePatch,
  now = Date.now()
): Promise<MatchRoom | null> {
  const room = await patchPlayerStateAtomic(code, playerId, patch, now);
  if (!room) return null;
  const prevStatus = room.status;
  advanceRoomState(room, now);
  const bots = room.players.filter((p) => p.isBot);
  if (room.status !== prevStatus || (room.status === "active" && bots.length > 0)) {
    const startedNow = prevStatus === "waiting" && room.status === "countdown";
    return await updateRoomMetaAtomic(room, {
      clearBucket: room.status !== "waiting",
      bots: bots.length > 0 ? bots : undefined,
      initExercise: startedNow
        ? room.category === "situps"
          ? "situp"
          : room.category === "pushups"
            ? "pushup"
            : "squat"
        : undefined,
      initLastRepAt: startedNow ? room.startedAt ?? now : undefined,
    });
  }
  return room;
}

export async function startWaitingRoom(code: string): Promise<MatchRoom | null> {
  const room = await getRoom(code);
  if (!room) return null;
  if (room.status === "waiting" && room.players.length >= 2) {
    await removeQueueCode(queueBucketKey(room.mode, room.maxPlayers || 2), room.code);
    const now = Date.now();
    startCountdown(room, now);
    const initExercise: ExerciseKind =
      room.category === "situps"
        ? "situp"
        : room.category === "pushups"
          ? "pushup"
          : "squat";
    return await updateRoomMetaAtomic(room, {
      clearBucket: true,
      initExercise,
      initLastRepAt: room.startedAt ?? now,
    });
  }
  return room;
}

export async function attachBotOpponent(
  code: string,
  difficulty: BotDifficulty = "athlete",
  fillAll = true
): Promise<MatchRoom | null> {
  const room = await getRoom(code);
  if (!room) return null;
  const maxP = Math.max(2, Math.min(4, room.maxPlayers || 2));
  if (room.status !== "waiting") {
    return await getRoomAndAdvance(code, Date.now());
  }

  await removeQueueCode(queueBucketKey(room.mode, maxP), room.code);
  const taken = new Set(room.players.map((p) => p.name));
  const slots = fillAll ? maxP - room.players.length : Math.min(1, maxP - room.players.length);
  const addedBots: MatchPlayerState[] = [];
  for (let i = 0; i < slots; i++) {
    const bot = createBotPlayer(room.category, difficulty, taken);
    taken.add(bot.name);
    room.players.push(bot);
    addedBots.push(bot);
  }
  const now = Date.now();
  let initExercise: ExerciseKind | undefined;
  let initLastRepAt: number | undefined;
  if (room.players.length >= 2) {
    startCountdown(room, now);
    initExercise =
      room.category === "situps"
        ? "situp"
        : room.category === "pushups"
          ? "pushup"
          : "squat";
    initLastRepAt = room.startedAt ?? now;
  }
  return await updateRoomMetaAtomic(room, {
    clearBucket: true,
    bots: addedBots,
    initExercise,
    initLastRepAt,
  });
}

export async function cancelQueueRoom(code: string, playerId?: string): Promise<void> {
  const room = await getRoom(code);
  if (!room) return;
  if (room.status !== "waiting") return;
  await removeWaitingPlayerAtomic(
    code,
    playerId,
    queueBucketKey(room.mode, room.maxPlayers || 2)
  );
}
