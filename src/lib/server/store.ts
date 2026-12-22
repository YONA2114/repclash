import { Redis } from "@upstash/redis";
import { getRankInfo } from "@/lib/catalog";
import type { LeaderboardEntry, MatchRoom } from "@/types/game";

const ROOM_TTL_SEC = 60 * 25; // 25 minutes
const QUEUE_TTL_SEC = 60;

interface MemoryState {
  rooms: Map<string, MatchRoom>;
  queues: Map<string, { code: string; createdAt: number }[]>;
  leaderboard: LeaderboardEntry[];
}

const SEEDED_LEADERBOARD: LeaderboardEntry[] = [
  {
    playerId: "seed_1",
    name: "Kaelen_V",
    avatarColor: "#FF5A36",
    title: "Unbroken",
    tier: "APEX",
    elo: 1945,
    wins: 48,
    matches: 56,
    totalSquats: 1420,
    totalSitups: 980,
    totalReps: 2400,
    verifiedCamera: true,
    updatedAt: 1766390000000,
  },
  {
    playerId: "seed_2",
    name: "Maya_S",
    avatarColor: "#00D8FF",
    title: "Iron Circuit",
    tier: "DIAMOND",
    elo: 1742,
    wins: 37,
    matches: 49,
    totalSquats: 1120,
    totalSitups: 890,
    totalReps: 2010,
    verifiedCamera: true,
    updatedAt: 1766380000000,
  },
  {
    playerId: "seed_3",
    name: "RohanFit",
    avatarColor: "#C8FF00",
    title: "Tempo Killer",
    tier: "DIAMOND",
    elo: 1688,
    wins: 31,
    matches: 42,
    totalSquats: 1090,
    totalSitups: 615,
    totalReps: 1705,
    verifiedCamera: true,
    updatedAt: 1766370000000,
  },
  {
    playerId: "seed_4",
    name: "ElenaK",
    avatarColor: "#A78BFA",
    title: "Core Engine",
    tier: "PLATINUM",
    elo: 1564,
    wins: 28,
    matches: 40,
    totalSquats: 640,
    totalSitups: 930,
    totalReps: 1570,
    verifiedCamera: true,
    updatedAt: 1766360000000,
  },
  {
    playerId: "seed_5",
    name: "Kenji_Core",
    avatarColor: "#FACC15",
    title: "Depth Specialist",
    tier: "PLATINUM",
    elo: 1495,
    wins: 24,
    matches: 37,
    totalSquats: 820,
    totalSitups: 590,
    totalReps: 1410,
    verifiedCamera: true,
    updatedAt: 1766350000000,
  },
  {
    playerId: "seed_6",
    name: "PriyaV",
    avatarColor: "#10B981",
    title: "Arena Challenger",
    tier: "GOLD",
    elo: 1380,
    wins: 19,
    matches: 31,
    totalSquats: 690,
    totalSitups: 480,
    totalReps: 1170,
    verifiedCamera: true,
    updatedAt: 1766340000000,
  },
  {
    playerId: "seed_7",
    name: "MarcusT",
    avatarColor: "#38BDF8",
    title: "Depth Specialist",
    tier: "GOLD",
    elo: 1298,
    wins: 15,
    matches: 27,
    totalSquats: 540,
    totalSitups: 390,
    totalReps: 930,
    verifiedCamera: false,
    updatedAt: 1766330000000,
  },
  {
    playerId: "seed_8",
    name: "Zara_M",
    avatarColor: "#F43F5E",
    title: "Core Engine",
    tier: "SILVER",
    elo: 1190,
    wins: 11,
    matches: 22,
    totalSquats: 370,
    totalSitups: 420,
    totalReps: 790,
    verifiedCamera: true,
    updatedAt: 1766320000000,
  },
];

const globalForStore = globalThis as unknown as {
  __repclashStore?: MemoryState;
};

function getMemory(): MemoryState {
  if (!globalForStore.__repclashStore) {
    globalForStore.__repclashStore = {
      rooms: new Map(),
      queues: new Map(),
      leaderboard: [...SEEDED_LEADERBOARD],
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
  // Prune stale rooms occasionally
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

export async function getLeaderboardEntries(): Promise<LeaderboardEntry[]> {
  const redis = getRedis();
  if (redis) {
    const raw = await redis.get<LeaderboardEntry[]>("rc:leaderboard");
    if (raw && Array.isArray(raw) && raw.length > 0) return raw;
    await redis.set("rc:leaderboard", SEEDED_LEADERBOARD);
    return [...SEEDED_LEADERBOARD];
  }
  return [...getMemory().leaderboard];
}

export async function upsertLeaderboardEntry(
  input: Omit<LeaderboardEntry, "tier" | "updatedAt">
): Promise<LeaderboardEntry[]> {
  const entry: LeaderboardEntry = {
    ...input,
    tier: getRankInfo(input.elo).tier,
    updatedAt: Date.now(),
  };

  const list = await getLeaderboardEntries();
  const idx = list.findIndex((e) => e.playerId === entry.playerId);
  if (idx >= 0) {
    list[idx] = entry;
  } else {
    list.push(entry);
  }
  list.sort((a, b) => b.elo - a.elo || b.totalReps - a.totalReps);
  const trimmed = list.slice(0, 60);

  const redis = getRedis();
  if (redis) {
    await redis.set("rc:leaderboard", trimmed);
  } else {
    getMemory().leaderboard = trimmed;
  }
  return trimmed;
}
