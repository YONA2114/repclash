import { NextRequest, NextResponse } from "next/server";
import { joinWaitingRoom, type PlayerJoinInput } from "@/lib/server/matchmaking";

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
    const result = await joinWaitingRoom(body.code, body.player);
    if (result.error === "NOT_FOUND" || !result.room) {
      return NextResponse.json(
        { error: "Room code not found. Double-check or create a new room." },
        { status: 404 }
      );
    }
    if (result.error === "STARTED") {
      return NextResponse.json(
        { error: "That battle has already started." },
        { status: 409 }
      );
    }
    if (result.error === "FULL") {
      return NextResponse.json(
        { error: `Room is already full (${result.room.maxPlayers || 2}/${result.room.maxPlayers || 2} players).` },
        { status: 409 }
      );
    }
    return NextResponse.json({ room: result.room });
  } catch {
    return NextResponse.json({ error: "Failed to join room" }, { status: 500 });
  }
}
