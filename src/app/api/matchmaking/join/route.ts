import { NextRequest, NextResponse } from "next/server";
import {
  advanceRoomState,
  createPlayerState,
  type PlayerJoinInput,
} from "@/lib/server/matchmaking";
import { getRoom, saveRoom } from "@/lib/server/store";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      code?: string;
      player?: PlayerJoinInput;
    };
    if (!body.code || !body.player?.playerId) {
      return NextResponse.json(
        { error: "Room code and player required" },
        { status: 400 }
      );
    }
    const room = await getRoom(body.code);
    if (!room) {
      return NextResponse.json(
        { error: "Room code not found. Double-check or create a new room." },
        { status: 404 }
      );
    }
    const maxP = Math.max(2, Math.min(4, room.maxPlayers || 2));
    const alreadyIn = room.players.some(
      (p) => p.playerId === body.player!.playerId
    );
    if (!alreadyIn) {
      if (room.status !== "waiting") {
        return NextResponse.json(
          { error: "That battle has already started." },
          { status: 409 }
        );
      }
      if (room.players.length >= maxP) {
        return NextResponse.json(
          { error: `Room is already full (${maxP}/${maxP} players).` },
          { status: 409 }
        );
      }
      room.players.push(createPlayerState(body.player, room.category));
    }
    advanceRoomState(room, Date.now());
    await saveRoom(room);
    return NextResponse.json({ room });
  } catch {
    return NextResponse.json({ error: "Failed to join room" }, { status: 500 });
  }
}
