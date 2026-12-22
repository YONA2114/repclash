"use client";

import { useEffect, useMemo, useState } from "react";
import { Camera, Cpu, History, Trophy } from "lucide-react";
import { CATEGORIES, getInitials, getRankInfo, MODES } from "@/lib/catalog";
import { usePlayer } from "@/components/PlayerProvider";
import type { LeaderboardEntry } from "@/types/game";

type SortKey = "elo" | "totalReps" | "totalSquats" | "totalSitups";

export default function LeaderboardPage() {
  const { profile, hydrated, activeTitle } = usePlayer();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [sortKey, setSortKey] = useState<SortKey>("elo");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/leaderboard")
      .then((r) => r.json())
      .then((d: { entries?: LeaderboardEntry[] }) => {
        if (d.entries) setEntries(d.entries);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const ranked = useMemo(() => {
    const map = new Map<string, LeaderboardEntry>();
    for (const e of entries) map.set(e.playerId, e);
    if (hydrated) {
      map.set(profile.playerId, {
        playerId: profile.playerId,
        name: profile.name,
        avatarColor: profile.avatarColor,
        avatarUrl: profile.avatarUrl ?? null,
        title: activeTitle.label,
        tier: getRankInfo(profile.elo).tier,
        elo: profile.elo,
        wins: profile.stats.matchesWon,
        matches: profile.stats.matchesPlayed,
        totalSquats: profile.stats.totalSquats,
        totalSitups: profile.stats.totalSitups,
        totalReps: profile.stats.totalReps,
        verifiedCamera: profile.stats.cameraVerifiedReps > 0,
        updatedAt: 0,
        isCurrentUser: true,
      });
    }
    return Array.from(map.values()).sort((a, b) => b[sortKey] - a[sortKey]);
  }, [entries, profile, hydrated, activeTitle.label, sortKey]);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-8 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] text-[#00D8FF]">
            <Trophy className="h-3.5 w-3.5" /> Season Standings
          </div>
          <h1 className="mt-1 font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide text-white">
            Leaderboard
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Compete for Apex rank across ELO, squats, sit-ups, and total volume.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-white/[0.08] bg-[#111114] p-1">
          {[
            { id: "elo", label: "ELO" },
            { id: "totalReps", label: "Total Reps" },
            { id: "totalSquats", label: "Squats" },
            { id: "totalSitups", label: "Sit-Ups" },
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

      {/* Table */}
      <div className="overflow-x-auto rounded-3xl border border-white/[0.08] bg-[#111114]">
        <table className="w-full min-w-[640px] text-left">
          <thead>
            <tr className="border-b border-white/[0.08] text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              <th className="py-3.5 pl-5 pr-2 w-14">#</th>
              <th className="py-3.5 px-3">Athlete</th>
              <th className="py-3.5 px-3">Tier</th>
              <th className="py-3.5 px-3 text-right">ELO</th>
              <th className="py-3.5 px-3 text-right">Squats</th>
              <th className="py-3.5 px-3 text-right">Sit-Ups</th>
              <th className="py-3.5 px-3 text-right">Total</th>
              <th className="py-3.5 pl-3 pr-5 text-right">W/M</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {loading && ranked.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-sm text-zinc-500">
                  Loading arena standings...
                </td>
              </tr>
            ) : (
              ranked.map((entry, idx) => {
                const rank = getRankInfo(entry.elo);
                const isMe = entry.isCurrentUser || entry.playerId === profile.playerId;
                return (
                  <tr
                    key={entry.playerId}
                    className={`transition ${
                      isMe
                        ? "bg-[#C8FF00]/[0.07]"
                        : "hover:bg-white/[0.02]"
                    }`}
                  >
                    <td className="py-3.5 pl-5 pr-2 font-mono text-sm font-bold tabular-nums text-zinc-400">
                      {idx === 0 ? (
                        <span className="text-[#FACC15]">01</span>
                      ) : idx === 1 ? (
                        <span className="text-zinc-200">02</span>
                      ) : idx === 2 ? (
                        <span className="text-[#CD7F32]">03</span>
                      ) : (
                        String(idx + 1).padStart(2, "0")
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
                              <span title="Simulator / Mixed" className="text-zinc-600">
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
                      {m.squats} squats · {m.situps} sit-ups · {m.avgFormPct}% form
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
