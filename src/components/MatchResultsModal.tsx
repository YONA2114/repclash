"use client";

import Link from "next/link";
import {
  Award,
  Coins,
  Home,
  LayoutGrid,
  RefreshCw,
  Scale,
  Shield,
  Skull,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import { ACHIEVEMENT_BADGES, CATEGORIES, MODES } from "@/lib/catalog";
import type { BattleModeId, CategoryId } from "@/types/game";

interface MatchResultsModalProps {
  result: "WIN" | "LOSS" | "DRAW";
  reason: string;
  category: CategoryId;
  mode: BattleModeId;
  opponentName: string;
  opponentScore: number;
  myScore: number;
  squats: number;
  situps: number;
  pushups: number;
  perfectReps: number;
  avgFormPct: number;
  bestCombo: number;
  coinsEarned: number;
  xpEarned: number;
  eloDelta: number;
  rankTier?: string;
  rankMultiplier?: number;
  rankedUp?: boolean;
  leveledUp: boolean;
  newLevel: number;
  unlockedBadges: string[];
  standings?: {
    playerId: string;
    name: string;
    score: number;
    reps: number;
    isMe: boolean;
    isBot: boolean;
    eliminated?: boolean;
  }[];
  onRematch: () => void;
  onNewLobby: () => void;
}

export function MatchResultsModal({
  result,
  reason,
  category,
  mode,
  opponentName,
  opponentScore,
  myScore,
  squats,
  situps,
  pushups,
  perfectReps,
  avgFormPct,
  bestCombo,
  coinsEarned,
  xpEarned,
  eloDelta,
  rankTier,
  rankMultiplier,
  rankedUp,
  leveledUp,
  newLevel,
  unlockedBadges,
  standings,
  onRematch,
  onNewLobby,
}: MatchResultsModalProps) {
  const bannerColor =
    result === "WIN"
      ? "#C8FF00"
      : result === "DRAW"
        ? "#00D8FF"
        : "#FF5A36";

  const headline =
    result === "WIN"
      ? "VICTORY"
      : result === "DRAW"
        ? "TIE MATCH"
        : "DEFEATED";

  const subMessage =
    result === "WIN"
      ? reason
      : result === "DRAW"
        ? !reason || reason === "Time expired" || reason === "Dead-heat tie score"
          ? "Dead-heat tie — both athletes finished level. Run a tiebreaker rematch!"
          : reason
        : reason || "You lost this battle — recover and strike back.";

  const BannerIcon =
    result === "LOSS" ? Skull : result === "DRAW" ? Scale : Trophy;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md overflow-y-auto"
      style={{
        background:
          result === "LOSS"
            ? "radial-gradient(circle at 50% 35%, rgba(255,90,54,0.22), rgba(0,0,0,0.92) 70%)"
            : result === "WIN"
              ? "radial-gradient(circle at 50% 35%, rgba(200,255,0,0.16), rgba(0,0,0,0.9) 70%)"
              : "radial-gradient(circle at 50% 35%, rgba(0,216,255,0.22), rgba(0,0,0,0.92) 70%)",
      }}
    >
      <div
        className="animate-slide-up w-full max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain rounded-3xl border bg-[#111114] p-5 sm:p-7 shadow-2xl"
        style={{ borderColor: `${bannerColor}55` }}
      >
        <div className="text-center">
          <div
            className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-[11px] font-mono uppercase tracking-[0.18em]"
            style={{
              borderColor: `${bannerColor}66`,
              backgroundColor: `${bannerColor}1f`,
              color: bannerColor,
            }}
          >
            <BannerIcon className="h-3.5 w-3.5" />
            {CATEGORIES[category].shortName} · {MODES[mode].shortName}
          </div>
          <h2
            className="font-display text-6xl sm:text-7xl font-extrabold uppercase tracking-tight leading-none"
            style={{ color: bannerColor }}
          >
            {headline}
          </h2>
          <p className="mt-2 text-sm text-zinc-300">{subMessage}</p>
        </div>

        {/* Score vs Score (or Full 3-4 Player Podium) */}
        {standings && standings.length >= 3 ? (
          <div className="mt-5 space-y-1.5 rounded-2xl border border-white/[0.08] bg-[#09090B] p-3">
            <div className="px-1 pb-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              Final Standings ({standings.length} Athletes)
            </div>
            {standings.map((row, idx) => (
              <div
                key={row.playerId}
                className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs font-mono ${
                  row.isMe
                    ? "border border-[#C8FF00]/40 bg-[#C8FF00]/10 text-white"
                    : "bg-white/[0.03] text-zinc-300"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-6 font-bold ${
                      idx === 0
                        ? "text-[#FACC15]"
                        : idx === 1
                          ? "text-zinc-200"
                          : idx === 2
                            ? "text-[#CD7F32]"
                            : "text-zinc-500"
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <span className="truncate font-sans font-semibold">
                    {row.name} {row.isMe ? "(You)" : ""}
                  </span>
                  {row.eliminated && (
                    <span className="rounded bg-[#FF5A36]/20 px-1.5 py-0.5 text-[9px] text-[#FF5A36]">
                      OUT
                    </span>
                  )}
                </div>
                <div className="shrink-0 tabular-nums font-bold">
                  {row.score.toLocaleString()}{" "}
                  <span className="text-[10px] font-normal text-zinc-500">
                    ({row.reps})
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-3 items-center rounded-2xl border border-white/[0.08] bg-[#09090B] px-4 py-4 text-center">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                You
              </div>
              <div
                className="font-display text-4xl font-extrabold tabular-nums"
                style={{
                  color:
                    result === "DRAW"
                      ? "#00D8FF"
                      : result === "LOSS"
                        ? "#e4e4e7"
                        : "#C8FF00",
                }}
              >
                {myScore.toLocaleString()}
              </div>
            </div>
            <div className="font-display text-xl font-bold text-zinc-600">
              {result === "DRAW" ? "=" : "VS"}
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 truncate">
                {opponentName}
              </div>
              <div
                className="font-display text-4xl font-extrabold tabular-nums"
                style={{ color: result === "DRAW" ? "#00D8FF" : "#FF5A36" }}
              >
                {opponentScore.toLocaleString()}
              </div>
            </div>
          </div>
        )}

        {/* Telemetry Breakdown */}
        <div className="mt-4 grid grid-cols-5 gap-1.5 text-center">
          <div className="rounded-xl border border-white/[0.06] bg-[#09090B] py-2.5">
            <div className="font-mono text-sm font-bold text-white tabular-nums">
              {squats}
            </div>
            <div className="text-[9px] uppercase tracking-wider text-zinc-500">
              Squats
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-[#09090B] py-2.5">
            <div className="font-mono text-sm font-bold text-white tabular-nums">
              {situps}
            </div>
            <div className="text-[9px] uppercase tracking-wider text-zinc-500">
              Sit-Ups
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-[#09090B] py-2.5">
            <div className="font-mono text-sm font-bold text-white tabular-nums">
              {pushups}
            </div>
            <div className="text-[9px] uppercase tracking-wider text-zinc-500">
              Push-Ups
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-[#09090B] py-2.5">
            <div className="font-mono text-sm font-bold text-[#00D8FF] tabular-nums">
              {avgFormPct}%
            </div>
            <div className="text-[9px] uppercase tracking-wider text-zinc-500">
              Form
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-[#09090B] py-2.5">
            <div className="font-mono text-sm font-bold text-[#FACC15] tabular-nums">
              {bestCombo}x
            </div>
            <div className="text-[9px] uppercase tracking-wider text-zinc-500">
              Combo
            </div>
          </div>
        </div>

        {/* Rewards Row */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
          <div className="flex items-center gap-1.5 text-sm font-mono font-bold text-[#FACC15]">
            <Coins className="h-4 w-4" /> +{coinsEarned} RC
          </div>
          <div className="flex items-center gap-1.5 text-sm font-mono font-bold text-[#C8FF00]">
            <Zap className="h-4 w-4" /> +{xpEarned} XP
          </div>
          <div
            className={`flex items-center gap-1.5 text-sm font-mono font-bold ${
              eloDelta >= 0 ? "text-[#00D8FF]" : "text-[#FF5A36]"
            }`}
          >
            <Shield className="h-4 w-4" />
            {eloDelta >= 0 ? `+${eloDelta}` : eloDelta} ELO
            {rankMultiplier && rankMultiplier > 1 && eloDelta > 0 && (
              <span className="rounded bg-[#00D8FF]/15 px-1.5 py-0.5 text-[10px] text-[#00D8FF]">
                {rankMultiplier}x
              </span>
            )}
          </div>
          <div className="text-xs font-mono text-zinc-400">
            {perfectReps} perfect
          </div>
        </div>

        {(leveledUp || rankedUp || unlockedBadges.length > 0) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {rankedUp && rankTier && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#00D8FF]/15 border border-[#00D8FF]/40 px-3 py-1 text-xs font-semibold text-[#00D8FF]">
                <Trophy className="h-3 w-3" /> Rank Up · {rankTier}
                {rankMultiplier ? ` (${rankMultiplier}x ELO)` : ""}
              </span>
            )}
            {leveledUp && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C8FF00]/15 border border-[#C8FF00]/40 px-3 py-1 text-xs font-semibold text-[#C8FF00]">
                <Zap className="h-3 w-3" /> Level Up · LVL {newLevel}
              </span>
            )}
            {unlockedBadges.map((id) => {
              const b = ACHIEVEMENT_BADGES.find((x) => x.id === id);
              return (
                <span
                  key={id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FACC15]/15 border border-[#FACC15]/40 px-3 py-1 text-xs font-semibold text-[#FACC15]"
                >
                  <Award className="h-3 w-3" /> {b?.name ?? id}
                </span>
              );
            })}
          </div>
        )}

        {/* Primary Action */}
        <button
          type="button"
          onClick={onRematch}
          className={`mt-6 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-extrabold uppercase tracking-wider text-[#09090B] transition ${
            result === "DRAW"
              ? "bg-[#00D8FF] hover:bg-[#38e2ff]"
              : "bg-[#C8FF00] hover:bg-[#d7ff42]"
          }`}
        >
          <RefreshCw className="h-4 w-4" />
          {result === "LOSS"
            ? "Try Again"
            : result === "DRAW"
              ? "Rematch Tiebreaker"
              : "Play Again"}
        </button>

        {/* Secondary Navigation Back to Arena Menu & Main Hub */}
        <div className="mt-2.5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onNewLobby}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.04] px-3 py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/[0.08] transition"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Arena Menu
          </button>
          <Link
            href="/"
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.04] px-3 py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/[0.08] transition"
          >
            <Home className="h-3.5 w-3.5" />
            Main Menu
          </Link>
        </div>

        <Link
          href="/challenges"
          className="mt-3.5 flex items-center justify-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-[#C8FF00] transition"
        >
          <Target className="h-3.5 w-3.5" />
          Check Daily Challenge Progress & Claim Rewards
        </Link>
      </div>
    </div>
  );
}
