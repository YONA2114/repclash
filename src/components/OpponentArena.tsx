"use client";

import { useEffect, useRef } from "react";
import { Bot, Camera, Cpu, Wifi } from "lucide-react";
import { getRankInfo } from "@/lib/catalog";
import { drawCompactSkeleton } from "@/lib/pose/drawSkeleton";
import { quantizeCompactPose, synthesizePose } from "@/lib/pose/math";
import type { MatchPlayerState } from "@/types/game";

interface OpponentArenaProps {
  opponent: MatchPlayerState | null;
  myScore: number;
  myReps: number;
  targetReps: number | null;
}

export function OpponentArena({
  opponent,
  myScore,
  myReps,
  targetReps,
}: OpponentArenaProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !opponent) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const packet =
      opponent.compactPose && opponent.compactPose.length >= 22
        ? opponent.compactPose
        : quantizeCompactPose(
            synthesizePose(opponent.currentExercise, opponent.depthPct / 100)
          );

    drawCompactSkeleton(
      ctx,
      canvas.width,
      canvas.height,
      packet,
      opponent.skeletonColor || "#FF5A36",
      {
        pulse: opponent.phase === "REP",
        backgroundGrid: true,
      }
    );
  }, [opponent]);

  if (!opponent) {
    return (
      <div className="rounded-3xl border border-white/[0.08] bg-[#111114] p-5 text-center">
        <div className="text-sm text-zinc-400">Waiting for opponent...</div>
      </div>
    );
  }

  const rank = getRankInfo(opponent.elo);
  const delta = myScore - opponent.score;
  const repDelta = myReps - opponent.totalReps;
  const oppProgress = targetReps
    ? Math.min(100, Math.round((opponent.totalReps / targetReps) * 100))
    : 0;

  return (
    <div className="flex flex-col gap-3 rounded-3xl border border-white/[0.1] bg-[#111114] p-4 shadow-xl">
      {/* Opponent identity header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-display font-extrabold text-[#09090B]"
            style={{ backgroundColor: opponent.avatarColor }}
          >
            {opponent.avatarInitials}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-semibold text-sm text-white">
                {opponent.name}
              </span>
              {opponent.isBot ? (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FF5A36]/20 px-1.5 py-0.5 text-[9px] font-mono font-bold text-[#FF5A36]">
                  <Bot className="h-2.5 w-2.5" /> AI
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#00D8FF]/20 px-1.5 py-0.5 text-[9px] font-mono font-bold text-[#00D8FF]">
                  <Wifi className="h-2.5 w-2.5" /> LIVE
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-400">
              <span style={{ color: rank.color }}>{rank.tier}</span>
              <span>·</span>
              <span>{opponent.elo}</span>
            </div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
            Score
          </div>
          <div className="font-display text-2xl font-extrabold leading-none text-white tabular-nums">
            {opponent.score.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Live Skeleton Mirror Canvas */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/[0.06] bg-[#09090B]">
        <canvas
          ref={canvasRef}
          width={360}
          height={270}
          className="h-full w-full block"
        />

        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full border border-white/10 bg-[#09090B]/80 px-2.5 py-0.5 text-[10px] font-mono uppercase text-zinc-300">
          {opponent.isBot ? (
            <Bot className="h-3 w-3 text-[#FF5A36]" />
          ) : opponent.source === "camera" ? (
            <Camera className="h-3 w-3 text-[#00D8FF]" />
          ) : (
            <Cpu className="h-3 w-3 text-[#FACC15]" />
          )}
          {opponent.currentExercise === "squat"
            ? "Squatting"
            : opponent.currentExercise === "situp"
              ? "Sit-Ups"
              : "Push-Ups"}
        </div>

        <div className="absolute right-2.5 top-2.5 rounded-full border border-white/10 bg-[#09090B]/80 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#FF5A36]">
          {opponent.phase}
        </div>

        <div className="absolute left-2.5 bottom-2.5 rounded-lg border border-white/10 bg-[#09090B]/85 px-2.5 py-1">
          <span className="font-mono text-[10px] uppercase text-zinc-400 mr-1.5">
            Reps
          </span>
          <span className="font-display text-2xl font-extrabold text-white tabular-nums leading-none">
            {opponent.totalReps}
          </span>
        </div>
      </div>

      {/* Lead/Deficit Indicator */}
      <div
        className={`flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-mono font-bold ${
          delta > 0
            ? "border-[#C8FF00]/35 bg-[#C8FF00]/10 text-[#C8FF00]"
            : delta < 0
              ? "border-[#FF5A36]/35 bg-[#FF5A36]/10 text-[#FF5A36]"
              : "border-white/10 bg-white/[0.04] text-zinc-300"
        }`}
      >
        <span>
          {delta > 0 ? "YOU LEAD" : delta < 0 ? "OPPONENT LEADS" : "TIED CLASH"}
        </span>
        <span className="tabular-nums">
          {delta === 0
            ? `${repDelta >= 0 ? "+" : ""}${repDelta} reps`
            : `${delta > 0 ? "+" : ""}${delta} pts`}
        </span>
      </div>

      {/* Opponent telemetry grid */}
      <div className="grid grid-cols-4 gap-1.5 text-center">
        <div className="rounded-xl border border-white/[0.06] bg-[#09090B] py-2">
          <div className="font-mono text-sm font-bold text-white tabular-nums">
            {opponent.squats}
          </div>
          <div className="text-[9px] uppercase tracking-wider text-zinc-500">Squats</div>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-[#09090B] py-2">
          <div className="font-mono text-sm font-bold text-white tabular-nums">
            {opponent.situps}
          </div>
          <div className="text-[9px] uppercase tracking-wider text-zinc-500">Sit-Ups</div>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-[#09090B] py-2">
          <div className="font-mono text-sm font-bold text-white tabular-nums">
            {opponent.pushups ?? 0}
          </div>
          <div className="text-[9px] uppercase tracking-wider text-zinc-500">Push-Ups</div>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-[#09090B] py-2">
          <div className="font-mono text-sm font-bold text-[#00D8FF] tabular-nums">
            {opponent.rpm}
          </div>
          <div className="text-[9px] uppercase tracking-wider text-zinc-500">RPM</div>
        </div>
      </div>

      {targetReps && (
        <div>
          <div className="flex justify-between text-[10px] font-mono text-zinc-400 mb-1">
            <span>TARGET RACE</span>
            <span>
              {opponent.totalReps}/{targetReps}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#FF5A36] transition-all duration-200"
              style={{ width: `${oppProgress}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
