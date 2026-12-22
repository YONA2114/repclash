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
    const alreadyIn = room.players.some(
      (p) => p.playerId === body.player!.playerId
    );
    if (!alreadyIn) {
      if (room.players.length >= 2) {
        return NextResponse.json(
          { error: "Room is already full" },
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
