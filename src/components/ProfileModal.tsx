"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Cloud,
  LogIn,
  LogOut,
  Mail,
  Send,
  SlidersHorizontal,
  Trophy,
  X,
} from "lucide-react";
import { AVATAR_COLORS, getInitials, getNextRankInfo, getRankInfo } from "@/lib/catalog";
import { usePlayer } from "@/components/PlayerProvider";
import type { SensitivityLevel } from "@/types/game";

const TwoFactorPanel = dynamic(
  () => import("@/components/TwoFactorPanel").then((m) => m.TwoFactorPanel),
  { ssr: false }
);

const SENSITIVITIES: { id: SensitivityLevel; label: string; desc: string }[] = [
  { id: "strict", label: "Strict", desc: "Competition depth (< 88° squat knee, full crunch)" },
  { id: "standard", label: "Standard", desc: "Balanced tracking for most webcams & rooms" },
  { id: "accessible", label: "Accessible", desc: "Forgiving range for beginners or tight framing" },
];

export function ProfileModal() {
  const {
    profile,
    authUser,
    globalRank,
    totalPlayers,
    levelInfo,
    activeTitle,
    flags,
    profileModalOpen,
    setProfileModalOpen,
    updateProfileBasics,
    updateEmailPrefs,
    sendTestEmail,
    signOut,
  } = usePlayer();

  const [name, setName] = useState(profile.name);
  const [color, setColor] = useState(profile.avatarColor);
  const [sensitivity, setSensitivity] = useState<SensitivityLevel>(profile.sensitivity);
  const [sendingTest, setSendingTest] = useState(false);
  const [nameError, setNameError] = useState("");

  useEffect(() => {
    if (profileModalOpen) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setName(profile.name);
      setColor(profile.avatarColor);
      setSensitivity(profile.sensitivity);
      setNameError("");
    }
  }, [profileModalOpen, profile.name, profile.avatarColor, profile.sensitivity]);

  const validateName = (raw: string): string => {
    const trimmed = raw.trim();
    if (trimmed.length < 2) return "Callsign must be at least 2 characters.";
    if (trimmed.length > 22) return "Callsign must be 22 characters or fewer.";
    if (!/^[a-zA-Z0-9 _.-]+$/.test(trimmed)) {
      return "Use only letters, numbers, spaces, dots, hyphens, or underscores.";
    }
    return "";
  };

  if (!profileModalOpen) return null;
  const rank = getRankInfo(profile.elo);
  const nextRank = getNextRankInfo(profile.elo);
  const rankPct = nextRank
    ? Math.max(0, Math.min(100, Math.round(((profile.elo - rank.minElo) / Math.max(1, nextRank.minElo - rank.minElo)) * 100)))
    : 100;
  const xpPct = Math.min(
    100,
    Math.round((levelInfo.currentLevelXp / Math.max(1, levelInfo.nextLevelXp)) * 100)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm overflow-y-auto">
      <div className="animate-slide-up w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#111114] p-5 sm:p-6 shadow-2xl max-h-[88dvh] overflow-y-auto overscroll-contain">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {authUser?.avatarUrl || profile.avatarUrl ? (
              <img
                src={authUser?.avatarUrl ?? profile.avatarUrl ?? ""}
                alt={profile.name}
                className="h-12 w-12 rounded-2xl object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div
                className="flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-display font-extrabold text-[#09090B]"
                style={{ backgroundColor: color }}
              >
                {getInitials(name || profile.name)}
              </div>
            )}
            <div>
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white leading-none">
                Fighter Profile
              </h2>
              <p className="text-xs text-zinc-400 mt-1 flex items-center gap-2">
                <span>{activeTitle.label}</span>
                <span className="font-mono font-semibold" style={{ color: rank.color }}>
                  {rank.tier} · {profile.elo} ({rank.eloMultiplier}x ELO)
                </span>
              </p>
            </div>
          </div>
          <button
            onClick={() => setProfileModalOpen(false)}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-white"
            aria-label="Close profile modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Account Sync Banner */}
        {authUser ? (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-[#C8FF00]/30 bg-[#C8FF00]/[0.07] px-3.5 py-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#C8FF00]">
                <Cloud className="h-3.5 w-3.5 shrink-0" />
                Cloud Synced
                {globalRank && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/40 px-2 py-0.5 font-mono text-[10px] text-[#FACC15]">
                    <Trophy className="h-2.5 w-2.5" /> #{globalRank}/{totalPlayers}
                  </span>
                )}
              </div>
              {authUser.email && (
                <div className="truncate font-mono text-[10px] text-zinc-400 mt-0.5">
                  {authUser.email}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                void signOut();
                setProfileModalOpen(false);
              }}
              className="flex items-center gap-1 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:text-[#FF5A36] transition shrink-0"
            >
              <LogOut className="h-3 w-3" />
              Sign Out
            </button>
          </div>
        ) : (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5">
            <div className="text-xs text-zinc-400">
              Sign in with Google to appear on the <strong className="text-white">Global Leaderboard</strong> & get streak emails.
            </div>
            <Link
              href="/login"
              onClick={() => setProfileModalOpen(false)}
              className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[11px] font-bold text-[#09090B] hover:bg-zinc-200 transition shrink-0"
            >
              <LogIn className="h-3 w-3" />
              Google
            </Link>
          </div>
        )}

        {/* XP progress */}
        <div className="mt-4 rounded-xl border border-white/[0.06] bg-[#09090B] p-3.5">
          <div className="flex items-center justify-between text-xs font-mono mb-1.5">
            <span className="text-[#C8FF00] font-semibold">LEVEL {levelInfo.level}</span>
            <span className="text-zinc-400">
              {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} XP
            </span>
          </div>
          <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#C8FF00] transition-all duration-300"
              style={{ width: `${xpPct}%` }}
            />
          </div>
          {nextRank && (
            <div className="mt-2.5">
              <div className="flex justify-between text-[10px] font-mono text-zinc-400 mb-1">
                <span style={{ color: rank.color }}>{rank.tier} ({rank.eloMultiplier}x)</span>
                <span>
                  Next: <span style={{ color: nextRank.color }}>{nextRank.tier} ({nextRank.eloMultiplier}x)</span> · {nextRank.minElo - profile.elo} ELO
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${rankPct}%`, backgroundColor: rank.color }}
                />
              </div>
            </div>
          )}
          <div className="grid grid-cols-4 gap-1.5 mt-3 text-center">
            <div>
              <div className="font-mono text-sm font-bold text-white tabular-nums">
                {profile.stats.totalSquats}
              </div>
              <div className="text-[9px] uppercase tracking-wider text-zinc-500">Squats</div>
            </div>
            <div>
              <div className="font-mono text-sm font-bold text-white tabular-nums">
                {profile.stats.totalSitups}
              </div>
              <div className="text-[9px] uppercase tracking-wider text-zinc-500">Sit-Ups</div>
            </div>
            <div>
              <div className="font-mono text-sm font-bold text-white tabular-nums">
                {profile.stats.totalPushups ?? 0}
              </div>
              <div className="text-[9px] uppercase tracking-wider text-zinc-500">Push-Ups</div>
            </div>
            <div>
              <div className="font-mono text-sm font-bold text-white tabular-nums">
                {profile.stats.matchesWon}/{profile.stats.matchesPlayed}
              </div>
              <div className="text-[9px] uppercase tracking-wider text-zinc-500">Wins</div>
            </div>
          </div>
        </div>

        {/* Email Reminder Preferences */}
        {authUser && (
          <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#09090B] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Mail className="h-3.5 w-3.5 text-[#00D8FF]" />
                Email Reminders
              </span>
              <input
                type="checkbox"
                checked={profile.emailPrefs.enabled}
                onChange={(e) => updateEmailPrefs({ enabled: e.target.checked })}
                className="accent-[#C8FF00] h-4 w-4"
              />
            </div>
            {profile.emailPrefs.enabled && (
              <div className="space-y-1.5 pl-1 text-[11px] text-zinc-300">
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Streak-at-risk alerts</span>
                  <input
                    type="checkbox"
                    checked={profile.emailPrefs.streakRisk}
                    onChange={(e) => updateEmailPrefs({ streakRisk: e.target.checked })}
                    className="accent-[#C8FF00]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Daily & weekly events</span>
                  <input
                    type="checkbox"
                    checked={profile.emailPrefs.dailyEvents}
                    onChange={(e) => updateEmailPrefs({ dailyEvents: e.target.checked })}
                    className="accent-[#C8FF00]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Unclaimed points & rewards</span>
                  <input
                    type="checkbox"
                    checked={profile.emailPrefs.missedPoints}
                    onChange={(e) => updateEmailPrefs({ missedPoints: e.target.checked })}
                    className="accent-[#C8FF00]"
                  />
                </label>
                <button
                  type="button"
                  disabled={sendingTest}
                  onClick={async () => {
                    setSendingTest(true);
                    await sendTestEmail("test");
                    setSendingTest(false);
                  }}
                  className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] py-1.5 text-[11px] font-semibold text-[#00D8FF] hover:bg-white/[0.08] disabled:opacity-50"
                >
                  <Send className="h-3 w-3" />
                  {sendingTest ? "Sending..." : "Send Test Email"}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Two-Factor Authentication (Supabase TOTP MFA) */}
        {authUser && flags.twoFactorAuth && <TwoFactorPanel />}

        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="athlete-callsign-input" className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Athlete Callsign
            </label>
            <input
              id="athlete-callsign-input"
              type="text"
              maxLength={22}
              value={name}
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? "callsign-error" : undefined}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(validateName(e.target.value));
              }}
              placeholder="Enter handle"
              className={`mt-1.5 w-full rounded-xl border bg-[#09090B] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none ${
                nameError
                  ? "border-[#FF5A36] focus:border-[#FF5A36]"
                  : "border-white/[0.1] focus:border-[#C8FF00]"
              }`}
            />
            {nameError && (
              <p id="callsign-error" role="alert" className="mt-1.5 text-[11px] font-medium text-[#FF5A36]">
                {nameError}
              </p>
            )}
          </div>

          <div>
            <label className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Avatar Accent
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {AVATAR_COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  className={`h-8 w-8 rounded-full transition-transform ${
                    color === swatch ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#111114]" : "opacity-80 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: swatch }}
                  aria-label={`Select color ${swatch}`}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-medium uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              AI Rep Depth Sensitivity
            </label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {SENSITIVITIES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSensitivity(s.id)}
                  className={`rounded-xl border px-2.5 py-2 text-left transition ${
                    sensitivity === s.id
                      ? "border-[#C8FF00] bg-[#C8FF00]/10 text-white"
                      : "border-white/[0.08] bg-[#09090B] text-zinc-400 hover:border-white/20"
                  }`}
                >
                  <div className="text-xs font-semibold">{s.label}</div>
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500">
              {SENSITIVITIES.find((s) => s.id === sensitivity)?.desc}
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            onClick={() => setProfileModalOpen(false)}
            className="rounded-xl px-4 py-2 text-sm font-medium text-zinc-400 hover:text-white"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              const validation = validateName(name);
              if (validation) {
                setNameError(validation);
                return;
              }
              updateProfileBasics({ name, avatarColor: color, sensitivity });
              setProfileModalOpen(false);
            }}
            className="rounded-xl bg-[#C8FF00] px-5 py-2 text-sm font-bold text-[#09090B] hover:bg-[#d6ff3d] transition"
          >
            Save Profile
          </button>
        </div>
      </div>
    </div>
  );
}
