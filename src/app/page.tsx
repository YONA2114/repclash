"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Camera,
  Coins,
  Flame,
  Shield,
  Swords,
  Target,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import {
  CATEGORY_LIST,
  getRankInfo,
  MODE_LIST,
} from "@/lib/catalog";
import { getCountdownToMidnight, getDailyChallenges, getTodayKey } from "@/lib/challenges";
import { InstallAppPrompt } from "@/components/InstallAppPrompt";
import { HeroMannequin } from "@/components/HeroMannequin";
import { usePlayer } from "@/components/PlayerProvider";
import type { BattleModeId, CategoryId } from "@/types/game";

export default function HomePage() {
  const router = useRouter();
  const { profile, hydrated, globalRank, totalPlayers } = usePlayer();
  const [selectedCat, setSelectedCat] = useState<CategoryId>("squats");
  const [selectedMode, setSelectedMode] = useState<BattleModeId>("blitz");
  const [countdown, setCountdown] = useState("06:00:00");

  useEffect(() => {
    const update = () => setCountdown(getCountdownToMidnight());
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  const daily = useMemo(() => getDailyChallenges(getTodayKey()).slice(0, 3), []);
  const rank = getRankInfo(profile.elo);

  const launchArena = () => {
    router.push(`/arena?cat=${selectedCat}&mode=${selectedMode}`);
  };

  return (
    <div className="mx-auto max-w-7xl px-3.5 sm:px-6 pt-5 sm:pt-12 space-y-8 sm:space-y-12">
      <InstallAppPrompt />
      {/* HERO */}
      <section className="grid gap-8 lg:gap-10 lg:grid-cols-[1.15fr_0.95fr] items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C8FF00]/30 bg-[#C8FF00]/10 px-3 py-1 text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.16em] text-[#C8FF00]">
            <Camera className="h-3.5 w-3.5" />
            Real-Time AI Squat, Sit-Up & Push-Up Arena
          </div>

          <h1 className="mt-4 sm:mt-5 font-display text-5xl sm:text-7xl lg:text-[84px] font-extrabold uppercase tracking-tight leading-[0.92] text-white">
            Turn Every Rep
            <br />
            Into A <span className="text-[#C8FF00]">Battle.</span>
          </h1>

          <p className="mt-5 max-w-xl text-base sm:text-lg text-zinc-400 leading-relaxed">
            Real-time browser motion tracking counts every verified squat, sit-up, and push-up from your camera — no wearables, no video uploaded. Matchmake online across battle modes, chase daily streaks, and climb the ranks.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href={`/arena?cat=${selectedCat}&mode=${selectedMode}`}
              className="animate-pulse-glow inline-flex items-center gap-2 rounded-2xl bg-[#C8FF00] px-7 py-4 text-sm font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] transition"
            >
              <Swords className="h-4.5 w-4.5" />
              Enter Battle Arena
            </Link>
            <Link
              href="/train"
              className="inline-flex items-center gap-2 rounded-2xl border border-white/[0.14] bg-[#111114] px-6 py-4 text-sm font-bold uppercase tracking-wider text-white hover:border-white/30 hover:bg-white/[0.06] transition"
            >
              <Activity className="h-4.5 w-4.5 text-[#00D8FF]" />
              Solo AI Lab
            </Link>
          </div>

          {/* Athlete Snapshot Strip */}
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-xl">
            <div className="rounded-2xl border border-white/[0.07] bg-[#111114]/80 px-4 py-3">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                <Shield className="h-3 w-3" style={{ color: rank.color }} />
                Global Rank
              </div>
              <div className="mt-1 font-display text-2xl font-bold text-white leading-none">
                {hydrated && globalRank ? `#${globalRank}` : "Unranked"}
              </div>
              <div className="font-mono text-[11px] text-zinc-400 tabular-nums mt-0.5">
                {hydrated && globalRank
                  ? `of ${totalPlayers} · ${profile.elo} ELO`
                  : "Sign in to rank"}
              </div>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-[#111114]/80 px-4 py-3">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                <Flame className="h-3 w-3 text-[#FF5A36]" />
                Streak
              </div>
              <div className="mt-1 font-display text-2xl font-bold text-white leading-none tabular-nums">
                {hydrated ? profile.streakDays : 0} Days
              </div>
              <div className="font-mono text-[11px] text-zinc-400 mt-0.5">Active</div>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-[#111114]/80 px-4 py-3">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                <Zap className="h-3 w-3 text-[#C8FF00]" />
                Total Reps
              </div>
              <div className="mt-1 font-display text-2xl font-bold text-white leading-none tabular-nums">
                {hydrated ? profile.stats.totalReps : 0}
              </div>
              <div className="font-mono text-[11px] text-zinc-400 mt-0.5">Verified</div>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-[#111114]/80 px-4 py-3">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                <Coins className="h-3 w-3 text-[#FACC15]" />
                Balance
              </div>
              <div className="mt-1 font-display text-2xl font-bold text-white leading-none tabular-nums">
                {hydrated ? profile.coins : 0}
              </div>
              <div className="font-mono text-[11px] text-zinc-400 mt-0.5">RepCoins</div>
            </div>
          </div>
        </div>

        <HeroMannequin />
      </section>

      {/* QUICK QUEUE BAR */}
      <section className="rounded-3xl border border-white/[0.1] bg-[#111114] p-5 sm:p-6 shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-3 flex-1">
            <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#C8FF00]">
              Quick Matchmaking Queue
            </div>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_LIST.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCat(cat.id)}
                  className={`rounded-full border px-4 py-1.5 text-xs font-bold uppercase tracking-wider transition ${
                    selectedCat === cat.id
                      ? "bg-white text-[#09090B] border-white"
                      : "border-white/10 bg-[#09090B] text-zinc-400 hover:text-white hover:border-white/25"
                  }`}
                >
                  {cat.shortName}
                </button>
              ))}
              <span className="hidden sm:inline-block w-px h-7 bg-white/10 mx-1" />
              {MODE_LIST.filter((m) => !m.isPrivate).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setSelectedMode(mode.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    selectedMode === mode.id
                      ? "border-[#C8FF00] bg-[#C8FF00]/15 text-[#C8FF00]"
                      : "border-white/10 bg-[#09090B] text-zinc-400 hover:text-white"
                  }`}
                >
                  {mode.shortName}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={launchArena}
            className="shrink-0 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#C8FF00] px-7 py-4 text-sm font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] transition"
          >
            Find Opponent
            <ArrowRight className="h-4.5 w-4.5" />
          </button>
        </div>
      </section>

      {/* CATEGORIES & MODES MATRIX */}
      <section className="grid gap-6 lg:grid-cols-[1.25fr_0.95fr]">
        <div>
          <div className="flex items-end justify-between mb-4">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-white">
                Battle Categories
              </h2>
              <p className="text-sm text-zinc-400">
                Choose your movement discipline — every angle is tracked live.
              </p>
            </div>
            <Link
              href="/arena"
              className="text-xs font-mono uppercase tracking-wider text-[#C8FF00] hover:underline"
            >
              All modes →
            </Link>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            {CATEGORY_LIST.map((cat) => (
              <Link
                key={cat.id}
                href={`/arena?cat=${cat.id}&mode=${selectedMode}`}
                className="group rounded-3xl border border-white/[0.08] bg-[#111114] p-5 hover:border-white/25 transition-all flex flex-col justify-between last:sm:col-span-2"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase"
                      style={{ backgroundColor: cat.accentMuted, color: cat.accent }}
                    >
                      {cat.exercises.join(" + ")}
                    </span>
                    <ArrowRight className="h-4 w-4 text-zinc-500 transition-transform group-hover:translate-x-1 group-hover:text-white" />
                  </div>
                  <h3 className="mt-3 font-display text-2xl font-bold uppercase tracking-wide text-white">
                    {cat.name}
                  </h3>
                  <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                    {cat.tagline}
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-center justify-between text-[11px] font-mono text-zinc-500">
                  <span>Race target</span>
                  <span className="text-zinc-200 font-semibold">{cat.raceTarget} reps</span>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Daily Challenges Preview */}
        <div className="rounded-3xl border border-white/[0.08] bg-[#111114] p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.16em] text-[#FACC15]">
                <Target className="h-3.5 w-3.5" />
                Daily Challenges
              </div>
              <h2 className="mt-1 font-display text-3xl font-extrabold uppercase tracking-wide text-white">
                Earn Rewards
              </h2>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-1.5 text-right">
              <div className="text-[9px] font-mono uppercase text-zinc-500">Resets in</div>
              <div className="font-mono text-xs font-bold text-white tabular-nums">
                {countdown}
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-3 flex-1">
            {daily.map((ch) => {
              const prog = hydrated
                ? profile.dailyProgress[ch.id]?.current ?? 0
                : 0;
              const pct = Math.min(100, Math.round((prog / ch.target) * 100));
              const done = prog >= ch.target;
              return (
                <div
                  key={ch.id}
                  className="rounded-2xl border border-white/[0.07] bg-[#09090B] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {ch.title}
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        {ch.description}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-bold text-[#FACC15]">
                      +{ch.rewardCoins} RC
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center gap-2.5">
                    <div className="h-1.5 flex-1 rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: done ? "#C8FF00" : ch.accent,
                        }}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-zinc-400 tabular-nums w-12 text-right">
                      {Math.min(prog, ch.target)}/{ch.target}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <Link
            href="/challenges"
            className="mt-5 flex items-center justify-center gap-2 rounded-2xl border border-[#FACC15]/35 bg-[#FACC15]/10 px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-[#FACC15] hover:bg-[#FACC15]/20 transition"
          >
            Open Challenges & Streak Calendar
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="rounded-3xl border border-white/[0.08] bg-[#111114]/70 p-6 sm:p-8 arena-grid">
        <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white mb-6">
          How REPCLASH Works
        </h2>
        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              icon: Camera,
              step: "01",
              title: "Browser AI Pose Detection",
              desc: "MediaPipe Pose Landmarker runs locally on your GPU/CPU. Only joint angles are computed — zero video ever leaves your device.",
              color: "#00D8FF",
            },
            {
              icon: Users,
              step: "02",
              title: "Live Matchmaking & Rooms",
              desc: "Queue into public 60s Blitz, Target Race, Endurance Clash, or Ranked Duel — or share a 6-character code to duel friends live.",
              color: "#C8FF00",
            },
            {
              icon: Trophy,
              step: "03",
              title: "Streaks, XP & Vault Unlocks",
              desc: "Every clean rep boosts your daily challenges, XP level, ELO rating, and RepCoins balance for custom skeleton glow themes & titles.",
              color: "#FACC15",
            },
          ].map(({ icon: Icon, step, title, desc, color }) => (
            <div
              key={step}
              className="rounded-2xl border border-white/[0.08] bg-[#09090B]/90 p-5"
            >
              <div className="flex items-center justify-between">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${color}1f`, color }}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <span className="font-mono text-xs font-bold text-zinc-600">
                  {step}
                </span>
              </div>
              <h3 className="mt-4 font-display text-2xl font-bold uppercase tracking-wide text-white">
                {title}
              </h3>
              <p className="mt-1.5 text-sm text-zinc-400 leading-relaxed">
                {desc}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
