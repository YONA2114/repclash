import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Redis } from "@upstash/redis";
import type {
  CategoryId,
  CompactPosePacket,
  ExerciseKind,
  ExercisePhase,
  MatchPlayerState,
  MatchRoom,
  TrackingSource,
} from "@/types/game";

const ROOM_TTL_SEC = 60 * 25; // 25 minutes
const OPEN_ROOM_MAX_AGE_MS = 120_000; // 2 minutes for waiting public squads

interface MemoryState {
  rooms: Map<string, MatchRoom>;
  queues: Map<string, { code: string; createdAt: number }[]>;
}

const globalForStore = globalThis as unknown as {
  __repclashStore?: MemoryState;
};

function getMemory(): MemoryState {
  if (!globalForStore.__repclashStore) {
    globalForStore.__repclashStore = {
      rooms: new Map(),
      queues: new Map(),
    };
  }
  return globalForStore.__repclashStore;
}

let cachedRedis: Redis | null | undefined;
function getRedis(): Redis | null {
  if (cachedRedis !== undefined) return cachedRedis;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    try {
      cachedRedis = new Redis({ url, token });
      return cachedRedis;
    } catch {
      cachedRedis = null;
      return null;
    }
  }
  cachedRedis = null;
  return null;
}

let cachedSupa: SupabaseClient | null | undefined;
function getSupa(): SupabaseClient | null {
  if (cachedSupa !== undefined) return cachedSupa;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (url && key) {
    cachedSupa = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    return cachedSupa;
  }
  cachedSupa = null;
  return null;
}

export function getStorageBackend(): "supabase" | "redis" | "memory" {
  if (getRedis()) return "redis";
  if (getSupa()) return "supabase";
  return "memory";
}

export interface PlayerStatePatch {
  squats?: number;
  situps?: number;
  pushups?: number;
  totalReps?: number;
  score?: number;
  perfectReps?: number;
  combo?: number;
  avgFormPct?: number;
  rpm?: number;
  phase?: ExercisePhase;
  currentExercise?: ExerciseKind;
  depthPct?: number;
  compactPose?: CompactPosePacket;
  source?: TrackingSource;
  forfeited?: boolean;
  failedEndurance?: boolean;
}

function applyPatchToPlayerObject(
  player: MatchPlayerState,
  patch: PlayerStatePatch,
  now: number
): void {
  player.lastSeenAt = Math.max(player.lastSeenAt || 0, now);
  if (typeof patch.squats === "number") {
    player.squats = Math.max(player.squats, Math.max(0, Math.min(2000, patch.squats)));
  }
  if (typeof patch.situps === "number") {
    player.situps = Math.max(player.situps, Math.max(0, Math.min(2000, patch.situps)));
  }
  if (typeof patch.pushups === "number") {
    player.pushups = Math.max(player.pushups, Math.max(0, Math.min(2000, patch.pushups)));
  }
  if (typeof patch.totalReps === "number") {
    const nextReps = Math.max(0, Math.min(4000, patch.totalReps));
    if (nextReps > player.totalReps) player.lastRepAt = now;
    player.totalReps = Math.max(player.totalReps, nextReps);
  }
  if (typeof patch.score === "number") {
    player.score = Math.max(player.score, Math.max(0, Math.min(1_000_000, patch.score)));
  }
  if (typeof patch.perfectReps === "number") {
    player.perfectReps = Math.max(player.perfectReps, Math.max(0, patch.perfectReps));
  }
  if (typeof patch.combo === "number") player.combo = Math.max(0, patch.combo);
  if (typeof patch.avgFormPct === "number") {
    player.avgFormPct = Math.max(0, Math.min(100, patch.avgFormPct));
  }
  if (typeof patch.rpm === "number") player.rpm = Math.max(0, Math.min(240, patch.rpm));
  if (patch.phase) player.phase = patch.phase;
  if (patch.currentExercise) player.currentExercise = patch.currentExercise;
  if (typeof patch.depthPct === "number") {
    player.depthPct = Math.max(0, Math.min(100, patch.depthPct));
  }
  if (Array.isArray(patch.compactPose) && patch.compactPose.length <= 32) {
    player.compactPose = patch.compactPose;
  }
  if (patch.source === "camera" || patch.source === "demo") player.source = patch.source;
  if (patch.forfeited) player.forfeited = true;
  if (patch.failedEndurance) player.failedEndurance = true;
}

export async function createRoomRecord(
  room: MatchRoom,
  queueBucket?: string | null
): Promise<MatchRoom> {
  const redis = getRedis();
  if (redis) {
    room.storageBackend = "redis";
    await redis.set(`rc:room:${room.code}`, room, { ex: ROOM_TTL_SEC });
    if (queueBucket && !room.isPrivate && room.status === "waiting") {
      await pushQueueCode(queueBucket, room.code);
    }
    return room;
  }

  const supa = getSupa();
  if (supa) {
    const { data, error } = await supa.rpc("rc_room_create", {
      p_room: room,
      p_queue_bucket: queueBucket ?? null,
    });
    if (error || !data) {
      console.error("[matchmaking/store] rc_room_create failed", error?.message);
      throw new Error(error?.message || "Failed to create room in database");
    }
    return data as MatchRoom;
  }

  room.storageBackend = "memory";
  const mem = getMemory();
  mem.rooms.set(room.code, room);
  const cutoff = Date.now() - ROOM_TTL_SEC * 1000;
  for (const [k, r] of mem.rooms.entries()) {
    if (r.createdAt < cutoff) mem.rooms.delete(k);
  }
  if (queueBucket && !room.isPrivate && room.status === "waiting") {
    await pushQueueCode(queueBucket, room.code);
  }
  return room;
}

export async function saveRoom(room: MatchRoom): Promise<void> {
  const redis = getRedis();
  if (redis) {
    await redis.set(`rc:room:${room.code}`, room, { ex: ROOM_TTL_SEC });
    return;
  }
  const supa = getSupa();
  if (supa) {
    const bots = room.players.filter((p) => p.isBot);
    const { error } = await supa.rpc("rc_room_update_meta", {
      p_code: room.code,
      p_meta: room,
      p_clear_bucket: room.status !== "waiting",
      p_bots: bots.length > 0 ? bots : null,
      p_init_exercise: null,
      p_init_last_rep_at: null,
    });
    if (error) {
      console.error("[matchmaking/store] saveRoom rc_room_update_meta failed", error.message);
    }
    return;
  }
  const mem = getMemory();
  mem.rooms.set(room.code, room);
  const cutoff = Date.now() - ROOM_TTL_SEC * 1000;
  for (const [k, r] of mem.rooms.entries()) {
    if (r.createdAt < cutoff) mem.rooms.delete(k);
  }
}

export async function getRoom(code: string): Promise<MatchRoom | null> {
  const upper = code.trim().toUpperCase();
  const redis = getRedis();
  if (redis) {
    const data = await redis.get<MatchRoom>(`rc:room:${upper}`);
    return data ?? null;
  }
  const supa = getSupa();
  if (supa) {
    const { data, error } = await supa.rpc("rc_room_get", { p_code: upper });
    if (error) {
      console.error("[matchmaking/store] rc_room_get failed", error.message);
      throw new Error(error.message);
    }
    return (data as MatchRoom | null) ?? null;
  }
  return getMemory().rooms.get(upper) ?? null;
}

export async function deleteRoom(code: string): Promise<void> {
  const upper = code.trim().toUpperCase();
  const redis = getRedis();
  if (redis) {
    await redis.del(`rc:room:${upper}`);
    return;
  }
  const supa = getSupa();
  if (supa) {
    await supa.rpc("rc_room_delete", { p_code: upper });
    return;
  }
  getMemory().rooms.delete(upper);
}

export async function joinRoomPlayerAtomic(
  code: string,
  player: MatchPlayerState,
  maxPlayers: number
): Promise<{ room: MatchRoom | null; error?: "NOT_FOUND" | "STARTED" | "FULL" }> {
  const upper = code.trim().toUpperCase();
  const supa = getSupa();
  if (!getRedis() && supa) {
    const { data, error } = await supa.rpc("rc_room_join_player", {
      p_code: upper,
      p_player: player,
      p_max_players: maxPlayers,
    });
    if (error) {
      console.error("[matchmaking/store] rc_room_join_player failed", error.message);
      throw new Error(error.message);
    }
    if (!data) return { room: null, error: "NOT_FOUND" };
    const obj = data as { error?: "STARTED" | "FULL"; room?: MatchRoom };
    if (obj.error) return { room: obj.room ?? null, error: obj.error };
    return { room: data as MatchRoom };
  }

  const room = await getRoom(upper);
  if (!room) return { room: null, error: "NOT_FOUND" };
  const already = room.players.some((p) => p.playerId === player.playerId);
  if (!already) {
    if (room.status !== "waiting") return { room, error: "STARTED" };
    if (room.players.length >= maxPlayers) return { room, error: "FULL" };
    room.players.push(player);
    await saveRoom(room);
  }
  return { room };
}

export async function patchPlayerStateAtomic(
  code: string,
  playerId: string,
  patch: PlayerStatePatch,
  now: number
): Promise<MatchRoom | null> {
  const upper = code.trim().toUpperCase();
  const supa = getSupa();
  if (!getRedis() && supa) {
    const { data, error } = await supa.rpc("rc_room_patch_player_state", {
      p_code: upper,
      p_player_id: playerId,
      p_patch: patch,
      p_now: now,
    });
    if (error) {
      console.error("[matchmaking/store] rc_room_patch_player_state failed", error.message);
      throw new Error(error.message);
    }
    return (data as MatchRoom | null) ?? null;
  }

  const room = await getRoom(upper);
  if (!room) return null;
  const player = room.players.find((p) => p.playerId === playerId);
  if (player && room.status !== "finished") {
    applyPatchToPlayerObject(player, patch, now);
    await saveRoom(room);
  }
  return room;
}

export async function updateRoomMetaAtomic(
  room: MatchRoom,
  options?: {
    clearBucket?: boolean;
    bots?: MatchPlayerState[];
    initExercise?: ExerciseKind;
    initLastRepAt?: number;
  }
): Promise<MatchRoom> {
  const supa = getSupa();
  if (!getRedis() && supa) {
    const { data, error } = await supa.rpc("rc_room_update_meta", {
      p_code: room.code,
      p_meta: room,
      p_clear_bucket: Boolean(options?.clearBucket || room.status !== "waiting"),
      p_bots: options?.bots && options.bots.length > 0 ? options.bots : null,
      p_init_exercise: options?.initExercise ?? null,
      p_init_last_rep_at: options?.initLastRepAt ?? null,
    });
    if (error) {
      console.error("[matchmaking/store] rc_room_update_meta failed", error.message);
      throw new Error(error.message);
    }
    return (data as MatchRoom | null) ?? room;
  }

  await saveRoom(room);
  return room;
}

export async function removeWaitingPlayerAtomic(
  code: string,
  playerId: string | undefined,
  queueBucket: string
): Promise<void> {
  const upper = code.trim().toUpperCase();
  const supa = getSupa();
  if (!getRedis() && supa) {
    if (!playerId) {
      await deleteRoom(upper);
      return;
    }
    const { error } = await supa.rpc("rc_room_remove_player", {
      p_code: upper,
      p_player_id: playerId,
    });
    if (error) {
      console.error("[matchmaking/store] rc_room_remove_player failed", error.message);
    }
    return;
  }

  const room = await getRoom(upper);
  if (!room || room.status !== "waiting") return;
  if (playerId) {
    room.players = room.players.filter((p) => p.playerId !== playerId);
  }
  if (!playerId || room.players.length === 0) {
    await removeQueueCode(queueBucket, room.code);
    return;
  }
  if (room.players.length < 2) {
    room.autoStartAt = null;
  }
  await saveRoom(room);
}

/**
 * Finds the best open public waiting room matching mode + maxPlayers whose
 * selected exercise pool overlaps with the incoming player's chosen categories.
 * Prefers fuller rooms so 3-4 player squads launch faster.
 */
export async function findMatchingOpenRoom(
  queueKey: string,
  requestedPool: CategoryId[],
  excludePlayerId: string
): Promise<{ room: MatchRoom; overlap: CategoryId[] } | null> {
  const now = Date.now();
  const redis = getRedis();
  const supa = getSupa();

  let candidates: MatchRoom[] = [];
  if (redis) {
    const raw = await redis.get<string[]>(`rc:qlist:${queueKey}`);
    const codes = Array.isArray(raw) ? raw : [];
    const freshCodes: string[] = [];
    for (const code of codes) {
      const room = await getRoom(code);
      if (!room || room.status !== "waiting" || room.isPrivate) continue;
      if (now - room.createdAt >= OPEN_ROOM_MAX_AGE_MS) continue;
      if (room.players.length >= (room.maxPlayers || 2)) continue;
      freshCodes.push(code);
      candidates.push(room);
    }
    await redis.set(`rc:qlist:${queueKey}`, freshCodes.slice(-30), { ex: 180 });
  } else if (supa) {
    const { data, error } = await supa.rpc("rc_room_list_open", {
      p_queue_bucket: queueKey,
      p_min_created_at: now - OPEN_ROOM_MAX_AGE_MS,
    });
    if (error) {
      console.error("[matchmaking/store] rc_room_list_open failed", error.message);
      return null;
    }
    candidates = Array.isArray(data) ? (data as MatchRoom[]) : [];
  } else {
    const mem = getMemory();
    const codes = (mem.queues.get(queueKey) ?? [])
      .filter((entry) => now - entry.createdAt < OPEN_ROOM_MAX_AGE_MS)
      .map((entry) => entry.code);
    const freshCodes: string[] = [];
    for (const code of codes) {
      const room = await getRoom(code);
      if (!room || room.status !== "waiting" || room.isPrivate) continue;
      if (now - room.createdAt >= OPEN_ROOM_MAX_AGE_MS) continue;
      if (room.players.length >= (room.maxPlayers || 2)) continue;
      freshCodes.push(code);
      candidates.push(room);
    }
    const list = (mem.queues.get(queueKey) ?? []).filter((e) =>
      freshCodes.includes(e.code)
    );
    mem.queues.set(queueKey, list);
  }

  let best: { room: MatchRoom; overlap: CategoryId[] } | null = null;
  for (const room of candidates) {
    if (room.status !== "waiting" || room.isPrivate) continue;
    if (now - room.createdAt >= OPEN_ROOM_MAX_AGE_MS) continue;
    if (room.players.length >= (room.maxPlayers || 2)) continue;
    if (room.players.some((p) => p.playerId === excludePlayerId)) continue;
    const roomPool =
      room.exercisePool && room.exercisePool.length > 0
        ? room.exercisePool
        : [room.category];
    const overlap = roomPool.filter((c) => requestedPool.includes(c));
    if (overlap.length === 0) continue;

    if (!best || room.players.length > best.room.players.length) {
      best = { room, overlap };
    }
  }

  return best;
}

export async function pushQueueCode(queueKey: string, code: string): Promise<void> {
  const redis = getRedis();
  if (redis) {
    const key = `rc:qlist:${queueKey}`;
    const raw = await redis.get<string[]>(key);
    const list = Array.isArray(raw) ? raw.filter((c) => c !== code) : [];
    list.push(code);
    await redis.set(key, list.slice(-30), { ex: 180 });
    return;
  }
  if (getSupa()) {
    // Queue index lives directly on match_rooms.queue_bucket in Supabase
    return;
  }
  const mem = getMemory();
  const list = (mem.queues.get(queueKey) ?? []).filter((e) => e.code !== code);
  list.push({ code, createdAt: Date.now() });
  mem.queues.set(queueKey, list.slice(-30));
}

export async function removeQueueCode(queueKey: string, code: string): Promise<void> {
  const redis = getRedis();
  if (redis) {
    const key = `rc:qlist:${queueKey}`;
    const raw = await redis.get<string[]>(key);
    if (Array.isArray(raw)) {
      await redis.set(
        key,
        raw.filter((c) => c !== code),
        { ex: 180 }
      );
    }
    return;
  }
  if (getSupa()) {
    // Cleared atomically via rc_room_update_meta(p_clear_bucket := true)
    return;
  }
  const mem = getMemory();
  const list = (mem.queues.get(queueKey) ?? []).filter((e) => e.code !== code);
  mem.queues.set(queueKey, list);
}
