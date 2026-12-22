import { NextRequest, NextResponse } from "next/server";
import { MODES } from "@/lib/catalog";
import {
  attachBotOpponent,
  cancelQueueRoom,
  createOrJoinQueue,
  normalizeCategoryPool,
  startWaitingRoom,
  type PlayerJoinInput,
} from "@/lib/server/matchmaking";
import type { BattleModeId, BotDifficulty, CategoryId } from "@/types/game";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: "queue" | "bot" | "start";
      code?: string;
      difficulty?: BotDifficulty;
      fillAll?: boolean;
      category?: CategoryId;
      categories?: CategoryId[];
      mode?: BattleModeId;
      maxPlayers?: number;
      player?: PlayerJoinInput;
    };

    if (body.action === "start" && body.code) {
      const room = await startWaitingRoom(body.code);
      if (!room) {
        return NextResponse.json({ error: "Room not found" }, { status: 404 });
      }
      return NextResponse.json({ room, matched: room.status !== "waiting" });
    }

    if (body.action === "bot" && body.code) {
      const room = await attachBotOpponent(
        body.code,
        body.difficulty ?? "athlete",
        body.fillAll !== false
      );
      if (!room) {
        return NextResponse.json({ error: "Room not found" }, { status: 404 });
      }
      return NextResponse.json({ room, matched: true });
    }

    const pool = normalizeCategoryPool(body.categories, body.category);
    const mode: BattleModeId =
      body.mode && MODES[body.mode] && body.mode !== "private"
        ? body.mode
        : "blitz";
    const maxPlayers = Math.max(2, Math.min(4, Math.round(body.maxPlayers ?? 2)));
    if (!body.player?.playerId) {
      return NextResponse.json({ error: "Missing player identity" }, { status: 400 });
    }

    const result = await createOrJoinQueue(pool, mode, maxPlayers, body.player);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Matchmaking request failed" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const playerId = req.nextUrl.searchParams.get("playerId") ?? undefined;
  if (code) {
    await cancelQueueRoom(code, playerId);
  }
  return NextResponse.json({ ok: true });
}
