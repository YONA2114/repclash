"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Coins,
  Crown,
  Flame,
  Mail,
  Send,
  Target,
  Zap,
} from "lucide-react";
import {
  getCountdownToMidnight,
  getDailyChallenges,
  getTodayKey,
  getWeeklyChallenges,
  getWeekKey,
  STREAK_REWARDS,
} from "@/lib/challenges";
import { usePlayer } from "@/components/PlayerProvider";
import type { ChallengeDefinition } from "@/types/game";

function ChallengeCard({
  def,
  current,
  claimed,
  onClaim,
}: {
  def: ChallengeDefinition;
  current: number;
  claimed: boolean;
  onClaim: () => void;
}) {
  const pct = Math.min(100, Math.round((current / def.target) * 100));
  const ready = current >= def.target && !claimed;

  return (
    <div
      className={`rounded-3xl border p-5 transition-all flex flex-col justify-between gap-4 ${
        def.scope === "bounty"
          ? "border-[#FACC15]/40 bg-gradient-to-br from-[#FACC15]/[0.08] to-[#111114]"
          : ready
            ? "border-[#C8FF00]/50 bg-[#C8FF00]/[0.06]"
            : "border-white/[0.08] bg-[#111114]"
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            {def.scope === "bounty" ? (
              <Crown className="h-4.5 w-4.5 text-[#FACC15]" />
            ) : (
              <Target className="h-4 w-4" style={{ color: def.accent }} />
            )}
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400">
              {def.scope === "bounty"
                ? "Daily Grand Bounty"
                : def.scope === "weekly"
                  ? "Weekly Milestone"
                  : "Daily Quest"}
            </span>
          </div>
          <div className="flex items-center gap-2 font-mono text-xs font-bold shrink-0">
            <span className="text-[#FACC15]">+{def.rewardCoins} RC</span>
            <span className="text-[#C8FF00]">+{def.rewardXp} XP</span>
          </div>
        </div>

        <h3 className="mt-2.5 font-display text-2xl font-bold uppercase tracking-wide text-white">
          {def.title}
        </h3>
        <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
          {def.description}
        </p>
      </div>

      <div className="space-y-3">
        <div>
          <div className="flex justify-between font-mono text-[11px] mb-1.5">
            <span className="text-zinc-400">Progress</span>
            <span className="text-white font-bold tabular-nums">
              {Math.min(current, def.target)} / {def.target}
            </span>
          </div>
          <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${pct}%`,
                backgroundColor: claimed || ready ? "#C8FF00" : def.accent,
              }}
            />
          </div>
        </div>

        {claimed ? (
          <div className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] py-2.5 text-xs font-mono uppercase tracking-wider text-zinc-400">
            <Check className="h-3.5 w-3.5 text-[#C8FF00]" />
            Claimed
          </div>
        ) : ready ? (
          <button
            type="button"
            onClick={onClaim}
            className="animate-pulse-glow w-full rounded-xl bg-[#C8FF00] py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] transition"
          >
            Claim Reward
          </button>
        ) : (
          <Link
            href={
              def.categoryHint
                ? `/arena?cat=${def.categoryHint}`
                : "/train"
            }
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#09090B] py-2.5 text-xs font-semibold text-zinc-200 hover:border-white/25 transition"
          >
            Play Now
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
    </div>
  );
}

export default function ChallengesPage() {
  const {
    profile,
    hydrated,
    authUser,
    emailConfigured,
    claimChallenge,
    claimStreakDay,
    updateEmailPrefs,
    sendTestEmail,
  } = usePlayer();
  const [countdown, setCountdown] = useState("06:00:00");
  const [sendingTest, setSendingTest] = useState(false);

  useEffect(() => {
    const tick = () => setCountdown(getCountdownToMidnight());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const daily = useMemo(() => getDailyChallenges(getTodayKey()), []);
  const weekly = useMemo(() => getWeeklyChallenges(getWeekKey()), []);

  const claimableCount = daily.filter((d) => {
    const entry = profile.dailyProgress[d.id];
    return entry && !entry.claimed && entry.current >= d.target;
  }).length +
    weekly.filter((w) => {
      const entry = profile.weeklyProgress[w.id];
      return entry && !entry.claimed && entry.current >= w.target;
    }).length;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-8 space-y-10">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] text-[#FACC15]">
            <Target className="h-3.5 w-3.5" /> Quests & Rewards
          </div>
          <h1 className="mt-1 font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide text-white">
            Daily Challenges
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Complete rotating daily quests, weekly milestones, and streak bonuses to earn RepCoins & XP.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {claimableCount > 0 && (
            <div className="rounded-2xl border border-[#C8FF00]/40 bg-[#C8FF00]/15 px-4 py-2 text-xs font-mono font-bold text-[#C8FF00]">
              {claimableCount} READY TO CLAIM
            </div>
          )}
          <div className="flex items-center gap-2 rounded-2xl border border-white/[0.1] bg-[#111114] px-4 py-2.5">
            <Clock className="h-4 w-4 text-[#FACC15]" />
            <div>
              <div className="text-[9px] font-mono uppercase tracking-wider text-zinc-500 leading-none">
                Next Reset
              </div>
              <div className="font-mono text-sm font-bold text-white tabular-nums mt-0.5 leading-none">
                {countdown}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 7-Day Login & Workout Streak Calendar */}
      <section className="rounded-3xl border border-white/[0.1] bg-[#111114] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FF5A36]/20 text-[#FF5A36]">
              <Flame className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white leading-none">
                7-Day Streak Track
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                Active streak:{" "}
                <strong className="text-white">
                  {hydrated ? profile.streakDays : 1} day(s)
                </strong>{" "}
                — claim rewards daily for the Day 7 chest.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-mono text-zinc-400">
            <Calendar className="h-3.5 w-3.5" />
            Cycle Day {hydrated ? profile.streakCycleDay : 1}/7
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {STREAK_REWARDS.map((r) => {
            const unlocked = hydrated && r.day <= profile.streakCycleDay;
            const claimed =
              hydrated &&
              profile.streakClaims.some((k) => k.endsWith(`:${r.day}`));
            const isChest = r.day === 7;

            return (
              <div
                key={r.day}
                className={`rounded-2xl border p-3.5 text-center flex flex-col justify-between gap-3 transition ${
                  claimed
                    ? "border-white/[0.06] bg-[#09090B]/60 opacity-70"
                    : unlocked
                      ? "border-[#C8FF00]/50 bg-[#C8FF00]/[0.08]"
                      : isChest
                        ? "border-[#FACC15]/30 bg-[#FACC15]/[0.05]"
                        : "border-white/[0.08] bg-[#09090B]"
                }`}
              >
                <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                  {r.label}
                </div>
                <div>
                  <div className="flex items-center justify-center gap-1 font-mono text-sm font-bold text-[#FACC15]">
                    <Coins className="h-3.5 w-3.5" />
                    {r.coins}
                  </div>
                  <div className="flex items-center justify-center gap-1 font-mono text-[11px] text-[#C8FF00] mt-0.5">
                    <Zap className="h-3 w-3" />
                    {r.xp} XP
                  </div>
                </div>
                {claimed ? (
                  <span className="inline-flex items-center justify-center gap-1 rounded-lg bg-white/[0.06] py-1.5 text-[10px] font-mono text-zinc-400">
                    <Check className="h-3 w-3 text-[#C8FF00]" /> Claimed
                  </span>
                ) : unlocked ? (
                  <button
                    type="button"
                    onClick={() => claimStreakDay(r.day)}
                    className="rounded-lg bg-[#C8FF00] py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42]"
                  >
                    Claim
                  </button>
                ) : (
                  <span className="rounded-lg border border-white/[0.06] py-1.5 text-[10px] font-mono text-zinc-500">
                    Locked
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Daily Quests */}
      <section>
        <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white mb-4">
          Today&apos;s Missions
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {daily.map((def) => {
            const prog = hydrated
              ? profile.dailyProgress[def.id] ?? { current: 0, claimed: false }
              : { current: 0, claimed: false };
            return (
              <ChallengeCard
                key={def.id}
                def={def}
                current={prog.current}
                claimed={prog.claimed}
                onClaim={() => claimChallenge(def.id, def.scope)}
              />
            );
          })}
        </div>
      </section>

      {/* Weekly Milestones */}
      <section>
        <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white mb-4">
          Weekly Milestones
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {weekly.map((def) => {
            const prog = hydrated
              ? profile.weeklyProgress[def.id] ?? { current: 0, claimed: false }
              : { current: 0, claimed: false };
            return (
              <ChallengeCard
                key={def.id}
                def={def}
                current={prog.current}
                claimed={prog.claimed}
                onClaim={() => claimChallenge(def.id, "weekly")}
              />
            );
          })}
        </div>
      </section>

      {/* Email Alerts Section */}
      <section className="rounded-3xl border border-white/[0.1] bg-[#111114] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-[#00D8FF]">
              <Mail className="h-3.5 w-3.5" />
              Email Notifications
            </div>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white">
              Never Miss A Streak Or Event
            </h2>
            <p className="mt-1 text-xs text-zinc-400 max-w-xl">
              Get emailed on your Google address when your streak is expiring, new daily/weekly events open, or unclaimed RepCoins remain before midnight reset.
            </p>
          </div>

          {authUser ? (
            <button
              type="button"
              disabled={sendingTest}
              onClick={async () => {
                setSendingTest(true);
                await sendTestEmail("streak_risk");
                setSendingTest(false);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[#00D8FF] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#3de4ff] transition disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {sendingTest ? "Sending..." : "Send Test Streak Email"}
            </button>
          ) : (
            <Link
              href="/login?next=/challenges"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#09090B] hover:bg-zinc-200 transition"
            >
              Sign In With Google
            </Link>
          )}
        </div>

        {authUser && (
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[
              {
                key: "streakRisk" as const,
                title: "Streak At Risk",
                desc: "Before midnight if you haven't logged a rep.",
              },
              {
                key: "dailyEvents" as const,
                title: "Daily & Weekly Events",
                desc: "New missions & global rank movement alerts.",
              },
              {
                key: "missedPoints" as const,
                title: "Missed Points",
                desc: "Unclaimed RepCoins & XP waiting to be collected.",
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-start justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#09090B] p-4 cursor-pointer"
              >
                <div>
                  <div className="text-sm font-semibold text-white">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    {item.desc}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={profile.emailPrefs.enabled && profile.emailPrefs[item.key]}
                  onChange={(e) =>
                    updateEmailPrefs({
                      enabled: true,
                      [item.key]: e.target.checked,
                    })
                  }
                  className="accent-[#C8FF00] h-4 w-4 mt-1"
                />
              </label>
            ))}
          </div>
        )}

        {authUser && !emailConfigured && (
          <p className="mt-3 text-[11px] font-mono text-[#FACC15]">
            Status: Preferences saved to Supabase. Add RESEND_API_KEY in Vercel & Supabase Edge Function Secrets to activate live email delivery.
          </p>
        )}
      </section>
    </div>
  );
}
