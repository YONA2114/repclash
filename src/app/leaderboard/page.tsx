"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Camera, Cpu, History, LogIn, Trophy, Users } from "lucide-react";
import {
  CATEGORIES,
  getInitials,
  getNextRankInfo,
  getRankInfo,
  MODES,
  RANK_TIERS,
} from "@/lib/catalog";
import { usePlayer } from "@/components/PlayerProvider";
import type { LeaderboardEntry } from "@/types/game";

type SortKey = "elo" | "totalReps" | "totalSquats" | "totalSitups" | "totalPushups";

export default function LeaderboardPage() {
  const { profile, hydrated, authUser } = usePlayer();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [sortKey, setSortKey] = useState<SortKey>("elo");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/leaderboard", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { entries?: LeaderboardEntry[] }) => {
        if (d.entries) setEntries(d.entries);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [profile.elo, profile.stats.totalReps]);

  const ranked = useMemo(() => {
    return [...entries].sort(
      (a, b) =>
        b[sortKey] - a[sortKey] ||
        b.totalReps - a.totalReps ||
        a.updatedAt - b.updatedAt
    );
  }, [entries, sortKey]);

  const myRank = authUser
    ? ranked.findIndex((e) => e.playerId === authUser.id) + 1
    : 0;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] text-[#00D8FF]">
            <Trophy className="h-3.5 w-3.5" /> Worldwide Google-Verified Standings
          </div>
          <h1 className="mt-1 font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide text-white">
            Global Leaderboard
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Ranked solely by real Google-signed-in players worldwide — zero bots or seeded accounts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#111114] px-3.5 py-2 font-mono text-xs text-zinc-300">
            <Users className="h-3.5 w-3.5 text-[#C8FF00]" />
            <span>{ranked.length} Athlete{ranked.length === 1 ? "" : "s"}</span>
            {myRank > 0 && (
              <>
                <span className="text-white/20">·</span>
                <span className="text-[#FACC15] font-bold">You: #{myRank}</span>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-white/[0.08] bg-[#111114] p-1">
            {[
              { id: "elo", label: "ELO" },
              { id: "totalReps", label: "Total Reps" },
              { id: "totalSquats", label: "Squats" },
              { id: "totalSitups", label: "Sit-Ups" },
              { id: "totalPushups", label: "Push-Ups" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortKey(opt.id as SortKey)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  sortKey === opt.id
                    ? "bg-[#C8FF00] text-[#09090B]"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!authUser && hydrated && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#C8FF00]/30 bg-[#C8FF00]/[0.07] px-5 py-4">
          <div className="text-sm text-zinc-200">
            Only <strong className="text-white">Google-signed-in players</strong> are ranked globally. Sign in to claim your rank across the world.
          </div>
          <Link
            href="/login?next=/leaderboard"
            className="inline-flex items-center gap-2 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] transition"
          >
            <LogIn className="h-3.5 w-3.5" />
            Sign In With Google
          </Link>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-3xl border border-white/[0.08] bg-[#111114]">
        <table className="w-full min-w-[720px] text-left">
          <thead>
            <tr className="border-b border-white/[0.08] text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              <th className="py-3.5 pl-5 pr-2 w-16">Rank</th>
              <th className="py-3.5 px-3">Athlete</th>
              <th className="py-3.5 px-3">Tier</th>
              <th className="py-3.5 px-3 text-right">ELO</th>
              <th className="py-3.5 px-3 text-right">Squats</th>
              <th className="py-3.5 px-3 text-right">Sit-Ups</th>
              <th className="py-3.5 px-3 text-right">Push-Ups</th>
              <th className="py-3.5 px-3 text-right">Total</th>
              <th className="py-3.5 pl-3 pr-5 text-right">W/M</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {loading ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-sm text-zinc-500">
                  Loading global standings...
                </td>
              </tr>
            ) : ranked.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-14 text-center">
                  <div className="text-sm font-semibold text-white">
                    Season Reset — Be the First on the Global Board!
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    Sign in with Google and complete a workout or battle to claim Global Rank #1.
                  </p>
                </td>
              </tr>
            ) : (
              ranked.map((entry, idx) => {
                const rank = getRankInfo(entry.elo);
                const isMe = authUser ? entry.playerId === authUser.id : false;
                return (
                  <tr
                    key={entry.playerId}
                    className={`transition ${
                      isMe ? "bg-[#C8FF00]/[0.07]" : "hover:bg-white/[0.02]"
                    }`}
                  >
                    <td className="py-3.5 pl-5 pr-2 font-mono text-sm font-bold tabular-nums text-zinc-400">
                      {idx === 0 ? (
                        <span className="text-[#FACC15]">#1</span>
                      ) : idx === 1 ? (
                        <span className="text-zinc-200">#2</span>
                      ) : idx === 2 ? (
                        <span className="text-[#CD7F32]">#3</span>
                      ) : (
                        `#${idx + 1}`
                      )}
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-3">
                        {entry.avatarUrl ? (
                          <img
                            src={entry.avatarUrl}
                            alt={entry.name}
                            className="h-9 w-9 shrink-0 rounded-xl object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-display font-extrabold text-[#09090B]"
                            style={{ backgroundColor: entry.avatarColor }}
                          >
                            {getInitials(entry.name)}
                          </div>
                        )}
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-white">
                              {entry.name}
                            </span>
                            {isMe && (
                              <span className="rounded-full bg-[#C8FF00] px-1.5 py-0.5 text-[9px] font-mono font-bold text-[#09090B]">
                                YOU
                              </span>
                            )}
                            {entry.verifiedCamera ? (
                              <span title="Verified AI Camera" className="text-[#00D8FF]">
                                <Camera className="h-3.5 w-3.5" />
                              </span>
                            ) : (
                              <span title="No camera reps yet" className="text-zinc-600">
                                <Cpu className="h-3.5 w-3.5" />
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {entry.title}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <span
                        className="rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase"
                        style={{ color: rank.color, backgroundColor: rank.bg }}
                      >
                        {rank.tier}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-sm font-bold text-white tabular-nums">
                      {entry.elo}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-sm text-zinc-300 tabular-nums">
                      {entry.totalSquats.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-sm text-zinc-300 tabular-nums">
                      {entry.totalSitups.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-sm text-zinc-300 tabular-nums">
                      {(entry.totalPushups ?? 0).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-sm font-semibold text-[#C8FF00] tabular-nums">
                      {entry.totalReps.toLocaleString()}
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right font-mono text-xs text-zinc-400 tabular-nums">
                      {entry.wins}/{entry.matches}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Rank Tier Ladder & ELO Scaling */}
      {(() => {
        const myTier = getRankInfo(profile.elo);
        const nextTier = getNextRankInfo(profile.elo);
        const tierSpan = nextTier ? nextTier.minElo - myTier.minElo : 1;
        const tierPct = nextTier
          ? Math.max(0, Math.min(100, Math.round(((profile.elo - myTier.minElo) / Math.max(1, tierSpan)) * 100)))
          : 100;
        const ladder = [...RANK_TIERS].reverse();
        return (
          <section className="rounded-3xl border border-white/[0.08] bg-[#111114] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-white">
                  Rank Tiers & ELO Scaling
                </h2>
                <p className="text-xs text-zinc-400">
                  Higher ranks unlock bigger ELO win multipliers across every arena battle.
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.1] bg-[#09090B] px-4 py-2 text-right">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  Your Tier · {myTier.eloMultiplier}x ELO
                </div>
                <div className="font-display text-xl font-bold leading-tight" style={{ color: myTier.color }}>
                  {myTier.tier} · {profile.elo} ELO
                </div>
              </div>
            </div>

            {nextTier && (
              <div>
                <div className="flex justify-between text-[11px] font-mono text-zinc-400 mb-1.5">
                  <span>Progress to {nextTier.tier} ({nextTier.eloMultiplier}x ELO)</span>
                  <span className="text-white tabular-nums">
                    {nextTier.minElo - profile.elo} ELO needed
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${tierPct}%`, backgroundColor: myTier.color }}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
              {ladder.map((t) => {
                const isCurrent = t.tier === myTier.tier;
                const unlocked = profile.elo >= t.minElo;
                return (
                  <div
                    key={t.tier}
                    className={`rounded-2xl border p-2.5 text-center transition ${
                      isCurrent
                        ? "bg-white/[0.07] shadow-lg"
                        : unlocked
                          ? "border-white/[0.08] bg-[#09090B]/90"
                          : "border-white/[0.05] bg-[#09090B]/50 opacity-65"
                    }`}
                    style={isCurrent ? { borderColor: t.color } : undefined}
                  >
                    <div className="font-display text-sm font-extrabold uppercase tracking-wide" style={{ color: t.color }}>
                      {t.tier}
                    </div>
                    <div className="font-mono text-[10px] text-zinc-400 tabular-nums mt-0.5">
                      {t.minElo}+
                    </div>
                    <div className="mt-1 inline-block rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold" style={{ backgroundColor: t.bg, color: t.color }}>
                      {t.eloMultiplier}x
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })()}

      {/* Match History */}
      <section>
        <div className="flex items-center gap-2 mb-4">
          <History className="h-5 w-5 text-zinc-400" />
          <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white">
            Your Recent Battles
          </h2>
        </div>

        {!hydrated || profile.matchHistory.length === 0 ? (
          <div className="rounded-3xl border border-white/[0.08] bg-[#111114] p-8 text-center text-sm text-zinc-400">
            No battles recorded yet. Step into the Arena to log your first match!
          </div>
        ) : (
          <div className="grid gap-3">
            {profile.matchHistory.slice(0, 10).map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#111114] px-5 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-lg px-2.5 py-1 font-mono text-xs font-extrabold ${
                      m.result === "WIN"
                        ? "bg-[#C8FF00]/15 text-[#C8FF00]"
                        : m.result === "DRAW"
                          ? "bg-[#00D8FF]/15 text-[#00D8FF]"
                          : "bg-[#FF5A36]/15 text-[#FF5A36]"
                    }`}
                  >
                    {m.result}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-white">
                      vs {m.opponentName}{" "}
                      <span className="text-xs font-normal text-zinc-500">
                        · {CATEGORIES[m.category].shortName} {MODES[m.mode].shortName}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500">
                      {m.squats} squats · {m.situps} sit-ups · {m.pushups ?? 0} push-ups · {m.avgFormPct}% form
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-4 font-mono text-sm tabular-nums">
                  <span className="text-white font-bold">
                    {m.myScore} — {m.opponentScore}
                  </span>
                  <span
                    className={
                      m.eloDelta >= 0 ? "text-[#00D8FF]" : "text-[#FF5A36]"
                    }
                  >
                    {m.eloDelta >= 0 ? `+${m.eloDelta}` : m.eloDelta} ELO
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
