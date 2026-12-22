import { NextRequest, NextResponse } from "next/server";
import { advanceRoomState } from "@/lib/server/matchmaking";
import { getRoom, saveRoom } from "@/lib/server/store";
import type {
  CompactPosePacket,
  ExerciseKind,
  ExercisePhase,
  TrackingSource,
} from "@/types/game";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      code?: string;
      playerId?: string;
      squats?: number;
      situps?: number;
      pushups?: number;
      totalReps?: number;
      score?: number;
      perfectReps?: number;
      combo?: number;
      avgFormPct?: number;
      rpm?: number;
      phase?: ExercisePhase;
      currentExercise?: ExerciseKind;
      depthPct?: number;
      compactPose?: CompactPosePacket;
      source?: TrackingSource;
      forfeited?: boolean;
      failedEndurance?: boolean;
    };

    if (!body.code || !body.playerId) {
      return NextResponse.json({ error: "Missing code or playerId" }, { status: 400 });
    }
    const room = await getRoom(body.code);
    if (!room) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    const player = room.players.find((p) => p.playerId === body.playerId);
    if (player && room.status !== "finished") {
      const now = Date.now();
      player.lastSeenAt = now;
      if (typeof body.squats === "number") player.squats = Math.max(0, Math.min(2000, body.squats));
      if (typeof body.situps === "number") player.situps = Math.max(0, Math.min(2000, body.situps));
      if (typeof body.pushups === "number") player.pushups = Math.max(0, Math.min(2000, body.pushups));
      if (typeof body.totalReps === "number") {
        if (body.totalReps > player.totalReps) player.lastRepAt = now;
        player.totalReps = Math.max(0, Math.min(4000, body.totalReps));
      }
      if (typeof body.score === "number") player.score = Math.max(0, Math.min(1_000_000, body.score));
      if (typeof body.perfectReps === "number") player.perfectReps = Math.max(0, body.perfectReps);
      if (typeof body.combo === "number") player.combo = Math.max(0, body.combo);
      if (typeof body.avgFormPct === "number") player.avgFormPct = Math.max(0, Math.min(100, body.avgFormPct));
      if (typeof body.rpm === "number") player.rpm = Math.max(0, Math.min(240, body.rpm));
      if (body.phase) player.phase = body.phase;
      if (body.currentExercise) player.currentExercise = body.currentExercise;
      if (typeof body.depthPct === "number") player.depthPct = Math.max(0, Math.min(100, body.depthPct));
      if (Array.isArray(body.compactPose) && body.compactPose.length <= 32) {
        player.compactPose = body.compactPose;
      }
      if (body.source === "camera" || body.source === "demo") player.source = body.source;
      if (body.forfeited) player.forfeited = true;
      if (body.failedEndurance) player.failedEndurance = true;
    }

    advanceRoomState(room, Date.now());
    await saveRoom(room);
    return NextResponse.json({ room });
  } catch {
    return NextResponse.json({ error: "Sync failed" }, { status: 500 });
  }
}
