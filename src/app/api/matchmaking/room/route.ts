import { NextRequest, NextResponse } from "next/server";
import { CATEGORIES, MODES } from "@/lib/catalog";
import {
  advanceRoomState,
  createPrivateRoom,
  type PlayerJoinInput,
} from "@/lib/server/matchmaking";
import { getRoom, saveRoom } from "@/lib/server/store";
import type { BattleModeId, CategoryId } from "@/types/game";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  if (!code) {
    return NextResponse.json({ error: "Room code required" }, { status: 400 });
  }
  const room = await getRoom(code);
  if (!room) {
    return NextResponse.json({ error: "Room not found or expired" }, { status: 404 });
  }
  advanceRoomState(room, Date.now());
  await saveRoom(room);
  return NextResponse.json({ room });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      category?: CategoryId;
      mode?: BattleModeId;
      player?: PlayerJoinInput;
    };
    const category: CategoryId =
      body.category && CATEGORIES[body.category] ? body.category : "squats";
    const mode: BattleModeId =
      body.mode && MODES[body.mode] ? body.mode : "blitz";
    if (!body.player?.playerId) {
      return NextResponse.json({ error: "Missing player identity" }, { status: 400 });
    }
    const room = await createPrivateRoom(category, mode, body.player);
    return NextResponse.json({ room });
  } catch {
    return NextResponse.json({ error: "Failed to create room" }, { status: 500 });
  }
}
