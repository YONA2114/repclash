import { NextRequest, NextResponse } from "next/server";
import { CATEGORIES, MODES } from "@/lib/catalog";
import {
  attachBotOpponent,
  cancelQueueRoom,
  createOrJoinQueue,
  type PlayerJoinInput,
} from "@/lib/server/matchmaking";
import type { BattleModeId, BotDifficulty, CategoryId } from "@/types/game";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: "queue" | "bot";
      code?: string;
      difficulty?: BotDifficulty;
      category?: CategoryId;
      mode?: BattleModeId;
      player?: PlayerJoinInput;
    };

    if (body.action === "bot" && body.code) {
      const room = await attachBotOpponent(
        body.code,
        body.difficulty ?? "athlete"
      );
      if (!room) {
        return NextResponse.json({ error: "Room not found" }, { status: 404 });
      }
      return NextResponse.json({ room, matched: true });
    }

    const category: CategoryId =
      body.category && CATEGORIES[body.category] ? body.category : "squats";
    const mode: BattleModeId =
      body.mode && MODES[body.mode] && body.mode !== "private"
        ? body.mode
        : "blitz";
    if (!body.player?.playerId) {
      return NextResponse.json({ error: "Missing player identity" }, { status: 400 });
    }

    const result = await createOrJoinQueue(category, mode, body.player);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Matchmaking request failed" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  if (code) {
    await cancelQueueRoom(code);
  }
  return NextResponse.json({ ok: true });
}
