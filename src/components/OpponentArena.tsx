"use client";

import { useEffect, useRef } from "react";
import { Bot, Camera, Cpu, Crown, Wifi } from "lucide-react";
import { getRankInfo } from "@/lib/catalog";
import { drawCompactSkeleton } from "@/lib/pose/drawSkeleton";
import { quantizeCompactPose, synthesizePose } from "@/lib/pose/math";
import type { MatchPlayerState } from "@/types/game";

function OpponentCanvasCard({
  opponent,
  compact,
  targetReps,
}: {
  opponent: MatchPlayerState;
  compact: boolean;
  targetReps: number | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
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

  const rank = getRankInfo(opponent.elo);
  const oppProgress = targetReps
    ? Math.min(100, Math.round((opponent.totalReps / targetReps) * 100))
    : 0;

  return (
    <div
      className={`rounded-2xl border bg-[#111114] ${
        opponent.forfeited || opponent.failedEndurance
          ? "border-[#FF5A36]/30 opacity-70"
          : "border-white/[0.1]"
      } ${compact ? "p-2.5 space-y-2" : "p-4 space-y-3 rounded-3xl shadow-xl"}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`flex shrink-0 items-center justify-center rounded-xl font-display font-extrabold text-[#09090B] ${
              compact ? "h-7 w-7 text-[11px]" : "h-10 w-10 text-sm"
            }`}
            style={{ backgroundColor: opponent.avatarColor }}
          >
            {opponent.avatarInitials}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <span className={`truncate font-semibold text-white ${compact ? "text-xs" : "text-sm"}`}>
                {opponent.name}
              </span>
              {opponent.isBot ? (
                <Bot className="h-3 w-3 shrink-0 text-[#FF5A36]" />
              ) : (
                <Wifi className="h-3 w-3 shrink-0 text-[#00D8FF]" />
              )}
            </div>
            <div className="text-[10px] font-mono text-zinc-400">
              <span style={{ color: rank.color }}>{rank.tier}</span> · {opponent.elo}
            </div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className={`font-display font-extrabold leading-none text-white tabular-nums ${compact ? "text-xl" : "text-2xl"}`}>
            {opponent.score.toLocaleString()}
          </div>
          {(opponent.forfeited || opponent.failedEndurance) && (
            <span className="text-[9px] font-mono font-bold text-[#FF5A36]">OUT</span>
          )}
        </div>
      </div>

      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-white/[0.06] bg-[#09090B]">
        <canvas
          ref={canvasRef}
          width={compact ? 240 : 360}
          height={compact ? 180 : 270}
          className="h-full w-full block"
        />

        <div className="absolute left-2 top-2 flex items-center gap-1 rounded-full border border-white/10 bg-[#09090B]/80 px-2 py-0.5 text-[9px] font-mono uppercase text-zinc-300">
          {opponent.isBot ? (
            <Bot className="h-2.5 w-2.5 text-[#FF5A36]" />
          ) : opponent.source === "camera" ? (
            <Camera className="h-2.5 w-2.5 text-[#00D8FF]" />
          ) : (
            <Cpu className="h-2.5 w-2.5 text-[#FACC15]" />
          )}
          {opponent.currentExercise === "squat"
            ? "Squat"
            : opponent.currentExercise === "situp"
              ? "Sit-Up"
              : "Push-Up"}
        </div>

        <div className="absolute right-2 top-2 rounded-full border border-white/10 bg-[#09090B]/80 px-2 py-0.5 font-mono text-[9px] font-bold text-[#FF5A36]">
          {opponent.phase}
        </div>

        <div className="absolute left-2 bottom-2 rounded-lg border border-white/10 bg-[#09090B]/85 px-2 py-0.5">
          <span className="font-mono text-[9px] uppercase text-zinc-400 mr-1">
            Reps
          </span>
          <span className={`font-display font-extrabold text-white tabular-nums leading-none ${compact ? "text-lg" : "text-2xl"}`}>
            {opponent.totalReps}
          </span>
        </div>
      </div>

      {!compact && (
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
      )}

      {targetReps && (
        <div>
          <div className="flex justify-between text-[10px] font-mono text-zinc-400 mb-1">
            <span>RACE</span>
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

interface OpponentArenaProps {
  opponent?: MatchPlayerState | null;
  opponents?: MatchPlayerState[];
  myName?: string;
  myScore: number;
  myReps: number;
  targetReps: number | null;
}

export function OpponentArena({
  opponent,
  opponents,
  myName = "You",
  myScore,
  myReps,
  targetReps,
}: OpponentArenaProps) {
  const list = opponents && opponents.length > 0 ? opponents : opponent ? [opponent] : [];

  if (list.length === 0) {
    return (
      <div className="rounded-3xl border border-white/[0.08] bg-[#111114] p-5 text-center">
        <div className="text-sm text-zinc-400">Waiting for opponent...</div>
      </div>
    );
  }

  if (list.length === 1) {
    const rival = list[0];
    const delta = myScore - rival.score;
    const repDelta = myReps - rival.totalReps;
    return (
      <div className="space-y-2.5">
        <div
          className={`flex items-center justify-between rounded-2xl border px-3.5 py-2 text-xs font-mono font-bold ${
            delta > 0
              ? "border-[#C8FF00]/35 bg-[#C8FF00]/10 text-[#C8FF00]"
              : delta < 0
                ? "border-[#FF5A36]/35 bg-[#FF5A36]/10 text-[#FF5A36]"
                : "border-white/10 bg-[#111114] text-zinc-300"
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
        <OpponentCanvasCard opponent={rival} compact={false} targetReps={targetReps} />
      </div>
    );
  }

  // Multi-player (3-4P Squad) Live Standings + Compact Rival Skeleton Grid
  const standings = [
    { id: "me", name: `${myName} (You)`, score: myScore, reps: myReps, isMe: true, out: false },
    ...list.map((p) => ({
      id: p.playerId,
      name: p.name,
      score: p.score,
      reps: p.totalReps,
      isMe: false,
      out: Boolean(p.forfeited || p.failedEndurance),
    })),
  ].sort((a, b) => b.score - a.score || b.reps - a.reps);

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-white/[0.1] bg-[#111114] p-3 space-y-1.5">
        <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-400 px-1">
          <span className="flex items-center gap-1">
            <Crown className="h-3 w-3 text-[#FACC15]" /> Live Squad Standings
          </span>
          <span>{list.length + 1} Players</span>
        </div>
        {standings.map((row, idx) => (
          <div
            key={row.id}
            className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-mono ${
              row.isMe
                ? "border border-[#C8FF00]/40 bg-[#C8FF00]/10 text-[#C8FF00]"
                : "bg-[#09090B] text-zinc-200"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className={idx === 0 ? "font-bold text-[#FACC15]" : "text-zinc-500"}>
                #{idx + 1}
              </span>
              <span className="truncate font-sans font-semibold">{row.name}</span>
              {row.out && (
                <span className="rounded bg-[#FF5A36]/20 px-1 text-[9px] text-[#FF5A36]">
                  OUT
                </span>
              )}
            </div>
            <span className="font-bold tabular-nums shrink-0">
              {row.score.toLocaleString()} <span className="text-[10px] text-zinc-500">({row.reps})</span>
            </span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
        {list.map((rival) => (
          <OpponentCanvasCard
            key={rival.playerId}
            opponent={rival}
            compact
            targetReps={targetReps}
          />
        ))}
      </div>
    </div>
  );
}
