import { NextRequest, NextResponse } from "next/server";
import { MODES } from "@/lib/catalog";
import {
  createPrivateRoom,
  getRoomAndAdvance,
  normalizeCategoryPool,
  type PlayerJoinInput,
} from "@/lib/server/matchmaking";
import type { BattleModeId, CategoryId } from "@/types/game";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  if (!code) {
    return NextResponse.json({ error: "Room code required" }, { status: 400 });
  }
  try {
    const room = await getRoomAndAdvance(code, Date.now());
    if (!room) {
      return NextResponse.json({ error: "Room not found or expired" }, { status: 404 });
    }
    return NextResponse.json({ room });
  } catch {
    return NextResponse.json({ error: "Failed to load room" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      category?: CategoryId;
      categories?: CategoryId[];
      mode?: BattleModeId;
      maxPlayers?: number;
      player?: PlayerJoinInput;
    };
    const pool = normalizeCategoryPool(body.categories, body.category);
    const mode: BattleModeId =
      body.mode && MODES[body.mode] ? body.mode : "blitz";
    const maxPlayers = Math.max(2, Math.min(4, Math.round(body.maxPlayers ?? 4)));
    if (!body.player?.playerId) {
      return NextResponse.json({ error: "Missing player identity" }, { status: 400 });
    }
    const room = await createPrivateRoom(pool, mode, maxPlayers, body.player);
    return NextResponse.json({ room });
  } catch {
    return NextResponse.json({ error: "Failed to create room" }, { status: 500 });
  }
}
