import { BOT_ROSTER, CATEGORIES, getInitials, MODES } from "@/lib/catalog";
import { quantizeCompactPose, synthesizePose } from "@/lib/pose/math";
import {
  getRoom,
  getStorageBackend,
  popMatchingQueueCode,
  pushQueueCode,
  removeQueueCode,
  saveRoom,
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
    elo: Math.max(400, Math.min(3500, Math.round(input.elo ?? 1120))),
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
  difficulty: BotDifficulty = "athlete"
): MatchPlayerState {
  const spec = BOT_ROSTER[difficulty] ?? BOT_ROSTER.athlete;
  const name = spec.names[Math.floor(Math.random() * spec.names.length)];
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
  room.status = "countdown";
  room.startedAt = now + 4000;
  room.endsAt = room.durationSec ? room.startedAt + room.durationSec * 1000 : null;
  for (const p of room.players) {
    p.lastRepAt = room.startedAt;
  }
}

export function advanceRoomState(room: MatchRoom, now = Date.now()): MatchRoom {
  if (room.status === "waiting" && room.players.length >= 2) {
    startCountdown(room, now);
  }

  if (room.status === "countdown" && room.startedAt && now >= room.startedAt) {
    room.status = "active";
  }

  // Allow forfeiting during either countdown or active battle
  if (room.status === "countdown" || room.status === "active") {
    const forfeited = room.players.find((p) => p.forfeited);
    if (forfeited) {
      const other = room.players.find((p) => p.playerId !== forfeited.playerId);
      finishRoom(room, other?.playerId ?? null, "Opponent forfeited", now);
      return room;
    }
  }

  if (room.status === "active" && room.startedAt) {
    const elapsedSec = Math.max(0, (now - room.startedAt) / 1000);

    // Deterministic progression for AI challenger if present
    for (const p of room.players) {
      if (!p.isBot) continue;
      const diff = getBotDifficultyFromId(p.playerId);
      const spec = BOT_ROSTER[diff];
      const baseSec =
        room.category === "situps"
          ? (spec.situpSecPerRep[0] + spec.situpSecPerRep[1]) / 2
          : room.category === "pushups"
            ? (spec.pushupSecPerRep[0] + spec.pushupSecPerRep[1]) / 2
            : (spec.squatSecPerRep[0] + spec.squatSecPerRep[1]) / 2;

      // Slight organic tempo curve using deterministic sine ripple
      const seedShift = (p.elo % 17) * 0.13;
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
        // freeform alternates every 5 reps across squat -> situp -> pushup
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

      // Smooth sinusoidal motion depth 0 -> 1 -> 0 for live opponent skeleton mirror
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

    // Check endurance elimination
    if (room.mode === "endurance") {
      const failedPlayers = room.players.filter((p) => p.failedEndurance);
      if (failedPlayers.length >= 2) {
        finishRoom(room, null, "Tie match — both missed pace clock", now);
        return room;
      }
      if (failedPlayers.length === 1) {
        const failed = failedPlayers[0];
        const other = room.players.find((p) => p.playerId !== failed.playerId);
        finishRoom(room, other?.playerId ?? null, "Outlasted opponent pace", now);
        return room;
      }
      // Also cap bots from failing forever: rookie drops at ~70s, athlete at ~115s, apex at ~175s
      for (const p of room.players) {
        if (!p.isBot) continue;
        const diff = getBotDifficultyFromId(p.playerId);
        const cap = diff === "rookie" ? 72 : diff === "athlete" ? 118 : 175;
        if (elapsedSec >= cap) {
          p.failedEndurance = true;
          const other = room.players.find((o) => o.playerId !== p.playerId);
          finishRoom(room, other?.playerId ?? null, "Opponent missed pace clock", now);
          return room;
        }
      }
    }

    // Check target race completion
    if (room.mode === "race" && room.targetReps) {
      const hitters = room.players
        .filter((p) => p.totalReps >= (room.targetReps ?? 999))
        .sort((a, b) => b.totalReps - a.totalReps || b.score - a.score);
      if (
        hitters.length >= 2 &&
        hitters[0].totalReps === hitters[1].totalReps &&
        hitters[0].score === hitters[1].score
      ) {
        finishRoom(room, null, `Tie match — both hit ${room.targetReps} reps`, now);
        return room;
      }
      if (hitters[0]) {
        finishRoom(room, hitters[0].playerId, `Reached ${room.targetReps} reps first`, now);
        return room;
      }
    }

    // Check timed battle end
    if (room.endsAt && now >= room.endsAt) {
      const sorted = [...room.players].sort(
        (a, b) => b.score - a.score || b.totalReps - a.totalReps
      );
      if (
        sorted.length >= 2 &&
        sorted[0].score === sorted[1].score &&
        sorted[0].totalReps === sorted[1].totalReps
      ) {
        finishRoom(room, null, "Tie match — equal score", now);
      } else {
        finishRoom(room, sorted[0]?.playerId ?? null, "Time expired", now);
      }
    }
  }

  return room;
}

export function finishRoom(
  room: MatchRoom,
  winnerId: string | null,
  reason: string,
  now = Date.now()
): void {
  if (room.status === "finished") return;
  room.status = "finished";
  room.finishedAt = now;
  room.winnerId = winnerId;
  room.winReason = reason;
}

export async function createOrJoinQueue(
  category: CategoryId,
  mode: BattleModeId,
  player: PlayerJoinInput
): Promise<{ room: MatchRoom; matched: boolean }> {
  const queueKey = `${category}:${mode}`;
  const matchedCode = await popMatchingQueueCode(queueKey, player.playerId);

  if (matchedCode) {
    const existing = await getRoom(matchedCode);
    if (existing && existing.status === "waiting" && existing.players.length === 1) {
      existing.players.push(createPlayerState(player, category));
      advanceRoomState(existing, Date.now());
      await saveRoom(existing);
      return { room: existing, matched: true };
    }
  }

  const code = generateRoomCode();
  const catMeta = CATEGORIES[category];
  const modeMeta = MODES[mode];
  const room: MatchRoom = {
    code,
    category,
    mode,
    isPrivate: false,
    targetReps: mode === "race" ? catMeta.raceTarget : null,
    durationSec: modeMeta.durationSec,
    status: "waiting",
    createdAt: Date.now(),
    startedAt: null,
    endsAt: null,
    finishedAt: null,
    winnerId: null,
    winReason: null,
    players: [createPlayerState(player, category)],
    storageBackend: getStorageBackend(),
  };
  await saveRoom(room);
  await pushQueueCode(queueKey, code);
  return { room, matched: false };
}

export async function createPrivateRoom(
  category: CategoryId,
  mode: BattleModeId,
  player: PlayerJoinInput
): Promise<MatchRoom> {
  const effectiveMode: BattleModeId = mode === "private" ? "blitz" : mode;
  const code = generateRoomCode();
  const catMeta = CATEGORIES[category];
  const modeMeta = MODES[effectiveMode];
  const room: MatchRoom = {
    code,
    category,
    mode: effectiveMode,
    isPrivate: true,
    targetReps: effectiveMode === "race" ? catMeta.raceTarget : null,
    durationSec: modeMeta.durationSec ?? 60,
    status: "waiting",
    createdAt: Date.now(),
    startedAt: null,
    endsAt: null,
    finishedAt: null,
    winnerId: null,
    winReason: null,
    players: [createPlayerState(player, category)],
    storageBackend: getStorageBackend(),
  };
  await saveRoom(room);
  return room;
}

export async function attachBotOpponent(
  code: string,
  difficulty: BotDifficulty = "athlete"
): Promise<MatchRoom | null> {
  const room = await getRoom(code);
  if (!room) return null;
  if (room.players.length >= 2) {
    advanceRoomState(room);
    await saveRoom(room);
    return room;
  }
  await removeQueueCode(`${room.category}:${room.mode}`, room.code);
  room.players.push(createBotPlayer(room.category, difficulty));
  advanceRoomState(room, Date.now());
  await saveRoom(room);
  return room;
}

export async function cancelQueueRoom(code: string): Promise<void> {
  const room = await getRoom(code);
  if (!room) return;
  await removeQueueCode(`${room.category}:${room.mode}`, room.code);
}
