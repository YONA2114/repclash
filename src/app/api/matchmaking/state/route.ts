import { NextRequest, NextResponse } from "next/server";
import { syncPlayerStateAndAdvance } from "@/lib/server/matchmaking";
import type { PlayerStatePatch } from "@/lib/server/store";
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

    const patch: PlayerStatePatch = {};
    if (typeof body.squats === "number") patch.squats = Math.max(0, Math.min(2000, Math.round(body.squats)));
    if (typeof body.situps === "number") patch.situps = Math.max(0, Math.min(2000, Math.round(body.situps)));
    if (typeof body.pushups === "number") patch.pushups = Math.max(0, Math.min(2000, Math.round(body.pushups)));
    if (typeof body.totalReps === "number") patch.totalReps = Math.max(0, Math.min(4000, Math.round(body.totalReps)));
    if (typeof body.score === "number") patch.score = Math.max(0, Math.min(1_000_000, Math.round(body.score)));
    if (typeof body.perfectReps === "number") patch.perfectReps = Math.max(0, Math.round(body.perfectReps));
    if (typeof body.combo === "number") patch.combo = Math.max(0, Math.round(body.combo));
    if (typeof body.avgFormPct === "number") patch.avgFormPct = Math.max(0, Math.min(100, Math.round(body.avgFormPct)));
    if (typeof body.rpm === "number") patch.rpm = Math.max(0, Math.min(240, Math.round(body.rpm)));
    if (body.phase) patch.phase = body.phase;
    if (body.currentExercise) patch.currentExercise = body.currentExercise;
    if (typeof body.depthPct === "number") patch.depthPct = Math.max(0, Math.min(100, Math.round(body.depthPct)));
    if (Array.isArray(body.compactPose) && body.compactPose.length <= 32) {
      patch.compactPose = body.compactPose;
    }
    if (body.source === "camera" || body.source === "demo") patch.source = body.source;
    if (body.forfeited) patch.forfeited = true;
    if (body.failedEndurance) patch.failedEndurance = true;

    const room = await syncPlayerStateAndAdvance(
      body.code,
      body.playerId,
      patch,
      Date.now()
    );
    if (!room) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }
    return NextResponse.json({ room });
  } catch {
    return NextResponse.json({ error: "Sync failed" }, { status: 500 });
  }
}
