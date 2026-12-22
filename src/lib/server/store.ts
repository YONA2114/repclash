import { Redis } from "@upstash/redis";
import type { MatchRoom } from "@/types/game";

const ROOM_TTL_SEC = 60 * 25; // 25 minutes
const QUEUE_TTL_SEC = 60;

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

export async function popMatchingQueueCode(
  queueKey: string,
  excludePlayerId: string
): Promise<string | null> {
  const now = Date.now();
  const redis = getRedis();
  if (redis) {
    const key = `rc:queue:${queueKey}`;
    const current = (await redis.get<string>(key)) ?? null;
    if (current) {
      const room = await getRoom(current);
      if (
        room &&
        room.status === "waiting" &&
        room.players.length === 1 &&
        room.players[0].playerId !== excludePlayerId &&
        now - room.createdAt < 45_000
      ) {
        await redis.del(key);
        return current;
      }
      if (!room || room.status !== "waiting" || now - room.createdAt >= 45_000) {
        await redis.del(key);
      }
    }
    return null;
  }

  const mem = getMemory();
  const list = (mem.queues.get(queueKey) ?? []).filter(
    (entry) => now - entry.createdAt < 45_000
  );
  let matched: string | null = null;
  const remaining: { code: string; createdAt: number }[] = [];
  for (const entry of list) {
    if (!matched) {
      const room = mem.rooms.get(entry.code);
      if (
        room &&
        room.status === "waiting" &&
        room.players.length === 1 &&
        room.players[0].playerId !== excludePlayerId
      ) {
        matched = entry.code;
        continue;
      }
      if (!room || room.status !== "waiting") continue;
    }
    remaining.push(entry);
  }
  mem.queues.set(queueKey, remaining);
  return matched;
}

export async function pushQueueCode(queueKey: string, code: string): Promise<void> {
  const redis = getRedis();
  if (redis) {
    await redis.set(`rc:queue:${queueKey}`, code, { ex: QUEUE_TTL_SEC });
    return;
  }
  const mem = getMemory();
  const list = mem.queues.get(queueKey) ?? [];
  list.push({ code, createdAt: Date.now() });
  mem.queues.set(queueKey, list.slice(-20));
}

export async function removeQueueCode(queueKey: string, code: string): Promise<void> {
  const redis = getRedis();
  if (redis) {
    const key = `rc:queue:${queueKey}`;
    const current = await redis.get<string>(key);
    if (current === code) await redis.del(key);
    return;
  }
  const mem = getMemory();
  const list = (mem.queues.get(queueKey) ?? []).filter((e) => e.code !== code);
  mem.queues.set(queueKey, list);
}
