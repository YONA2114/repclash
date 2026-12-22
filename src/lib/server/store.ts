import { Redis } from "@upstash/redis";
import type { CategoryId, MatchRoom } from "@/types/game";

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

export function getStorageBackend(): "redis" | "memory" {
  return getRedis() ? "redis" : "memory";
}

export async function saveRoom(room: MatchRoom): Promise<void> {
  const redis = getRedis();
  if (redis) {
    await redis.set(`rc:room:${room.code}`, room, { ex: ROOM_TTL_SEC });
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
  return getMemory().rooms.get(upper) ?? null;
}

export async function deleteRoom(code: string): Promise<void> {
  const upper = code.trim().toUpperCase();
  const redis = getRedis();
  if (redis) {
    await redis.del(`rc:room:${upper}`);
    return;
  }
  getMemory().rooms.delete(upper);
}

/**
 * Finds the best open public waiting room matching mode + maxPlayers whose
 * selected exercise pool overlaps with the incoming player's chosen categories.
 * Prefers fuller rooms so 4-player squads launch faster.
 */
export async function findMatchingOpenRoom(
  queueKey: string,
  requestedPool: CategoryId[],
  excludePlayerId: string
): Promise<{ room: MatchRoom; overlap: CategoryId[] } | null> {
  const now = Date.now();
  const redis = getRedis();
  let codes: string[] = [];

  if (redis) {
    const raw = await redis.get<string[]>(`rc:qlist:${queueKey}`);
    codes = Array.isArray(raw) ? raw : [];
  } else {
    const mem = getMemory();
    codes = (mem.queues.get(queueKey) ?? [])
      .filter((entry) => now - entry.createdAt < OPEN_ROOM_MAX_AGE_MS)
      .map((entry) => entry.code);
  }

  let best: { room: MatchRoom; overlap: CategoryId[] } | null = null;
  const freshCodes: string[] = [];

  for (const code of codes) {
    const room = await getRoom(code);
    if (!room || room.status !== "waiting" || room.isPrivate) continue;
    if (now - room.createdAt >= OPEN_ROOM_MAX_AGE_MS) continue;
    const maxP = room.maxPlayers || 2;
    if (room.players.length >= maxP) continue;
    freshCodes.push(code);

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

  if (redis) {
    await redis.set(`rc:qlist:${queueKey}`, freshCodes.slice(-30), { ex: 180 });
  } else {
    const mem = getMemory();
    const list = (mem.queues.get(queueKey) ?? []).filter((e) =>
      freshCodes.includes(e.code)
    );
    mem.queues.set(queueKey, list);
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
  const mem = getMemory();
  const list = (mem.queues.get(queueKey) ?? []).filter((e) => e.code !== code);
  mem.queues.set(queueKey, list);
}
