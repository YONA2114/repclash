"use client";

import {
  Activity,
  Award,
  Check,
  Coins,
  Crown,
  Flame,
  Layers,
  Lock,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from "lucide-react";
import {
  ACHIEVEMENT_BADGES,
  ARENA_TITLES,
  SKELETON_THEMES,
} from "@/lib/catalog";
import { usePlayer } from "@/components/PlayerProvider";

const BADGE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Zap,
  Activity,
  Flame,
  Trophy,
  Sparkles,
  Swords,
  Layers,
  Shield,
  Crown,
};

const RARITY_STYLES = {
  COMMON: "text-zinc-300 border-white/15 bg-white/[0.04]",
  RARE: "text-[#00D8FF] border-[#00D8FF]/35 bg-[#00D8FF]/10",
  EPIC: "text-[#A78BFA] border-[#A78BFA]/35 bg-[#A78BFA]/10",
  LEGENDARY: "text-[#FACC15] border-[#FACC15]/40 bg-[#FACC15]/10",
};

export default function VaultPage() {
  const {
    profile,
    hydrated,
    buyOrEquipTheme,
    buyOrEquipTitle,
    pushToast,
  } = usePlayer();

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-8 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] text-[#C8FF00]">
            <Award className="h-3.5 w-3.5" /> Armory & Achievements
          </div>
          <h1 className="mt-1 font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide text-white">
            Rewards Vault
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Spend RepCoins earned from reps and daily quests on live camera skeleton themes & fighter titles.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-[#FACC15]/30 bg-[#FACC15]/10 px-5 py-3">
          <Coins className="h-5 w-5 text-[#FACC15]" />
          <span className="font-mono text-xl font-bold text-white tabular-nums">
            {hydrated ? profile.coins.toLocaleString() : 0}
          </span>
          <span className="text-xs font-mono uppercase text-[#FACC15]">RC</span>
        </div>
      </div>

      {/* Skeleton Glow Themes */}
      <section>
        <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white mb-4">
          Live Skeleton Themes
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SKELETON_THEMES.map((theme) => {
            const unlocked = hydrated && profile.unlockedThemeIds.includes(theme.id);
            const equipped = hydrated && profile.selectedThemeId === theme.id;

            return (
              <div
                key={theme.id}
                className={`rounded-3xl border p-5 flex flex-col justify-between gap-4 transition ${
                  equipped
                    ? "border-[#C8FF00] bg-[#C8FF00]/[0.06]"
                    : "border-white/[0.08] bg-[#111114]"
                }`}
              >
                <div>
                  <div
                    className="h-24 w-full rounded-2xl relative overflow-hidden flex items-center justify-center"
                    style={{ background: theme.previewGradient }}
                  >
                    <svg viewBox="0 0 120 90" className="h-18 w-24 opacity-90">
                      <circle cx="60" cy="18" r="8" fill="none" stroke="#09090B" strokeWidth="4" />
                      <line x1="60" y1="26" x2="60" y2="54" stroke="#09090B" strokeWidth="5" strokeLinecap="round" />
                      <line x1="60" y1="34" x2="40" y2="46" stroke="#09090B" strokeWidth="4" strokeLinecap="round" />
                      <line x1="60" y1="34" x2="80" y2="46" stroke="#09090B" strokeWidth="4" strokeLinecap="round" />
                      <line x1="60" y1="54" x2="45" y2="80" stroke="#09090B" strokeWidth="4.5" strokeLinecap="round" />
                      <line x1="60" y1="54" x2="75" y2="80" stroke="#09090B" strokeWidth="4.5" strokeLinecap="round" />
                    </svg>
                  </div>
                  <div className="mt-4 flex items-center justify-between">
                    <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                      {theme.name}
                    </h3>
                    {!unlocked && (
                      <span className="font-mono text-xs font-bold text-[#FACC15]">
                        {theme.cost} RC
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">{theme.description}</p>
                </div>

                {equipped ? (
                  <div className="flex items-center justify-center gap-1.5 rounded-xl border border-[#C8FF00]/40 bg-[#C8FF00]/15 py-2.5 text-xs font-mono font-bold text-[#C8FF00]">
                    <Check className="h-3.5 w-3.5" />
                    Active In Arena
                  </div>
                ) : unlocked ? (
                  <button
                    type="button"
                    onClick={() => buyOrEquipTheme(theme.id)}
                    className="rounded-xl border border-white/15 bg-white/[0.06] py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/[0.12] transition"
                  >
                    Equip Theme
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const res = buyOrEquipTheme(theme.id);
                      if (!res.ok && res.reason) {
                        pushToast({
                          title: res.reason,
                          subtitle: "Complete daily quests to earn more RepCoins.",
                          tone: "coral",
                        });
                      }
                    }}
                    className="rounded-xl bg-[#FACC15] py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#fde047] transition"
                  >
                    Unlock · {theme.cost} RC
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Fighter Titles */}
      <section>
        <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white mb-4">
          Arena Titles
        </h2>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {ARENA_TITLES.map((t) => {
            const unlocked = hydrated && profile.unlockedTitleIds.includes(t.id);
            const equipped = hydrated && profile.selectedTitleId === t.id;
            return (
              <div
                key={t.id}
                className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
                  equipped
                    ? "border-[#C8FF00] bg-[#C8FF00]/[0.06]"
                    : "border-white/[0.08] bg-[#111114]"
                }`}
              >
                <div className="min-w-0">
                  <span
                    className={`inline-block rounded-full border px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${RARITY_STYLES[t.rarity]}`}
                  >
                    {t.rarity}
                  </span>
                  <div className="mt-1.5 font-display text-xl font-bold uppercase text-white truncate">
                    {t.label}
                  </div>
                  <div className="text-[11px] text-zinc-400">{t.description}</div>
                </div>
                {equipped ? (
                  <span className="shrink-0 rounded-lg bg-[#C8FF00]/20 px-3 py-1.5 font-mono text-[10px] font-bold text-[#C8FF00]">
                    ON
                  </span>
                ) : unlocked ? (
                  <button
                    type="button"
                    onClick={() => buyOrEquipTitle(t.id)}
                    className="shrink-0 rounded-lg border border-white/15 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/[0.08]"
                  >
                    Equip
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const res = buyOrEquipTitle(t.id);
                      if (!res.ok && res.reason) {
                        pushToast({ title: res.reason, tone: "coral" });
                      }
                    }}
                    className="shrink-0 rounded-lg bg-[#FACC15] px-3 py-1.5 font-mono text-[11px] font-extrabold text-[#09090B]"
                  >
                    {t.cost} RC
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Achievement Badges */}
      <section>
        <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white mb-4">
          Achievement Badges
        </h2>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {ACHIEVEMENT_BADGES.map((b) => {
            const unlocked = hydrated && profile.unlockedBadgeIds.includes(b.id);
            const Icon = BADGE_ICONS[b.icon] ?? Award;
            return (
              <div
                key={b.id}
                className={`rounded-2xl border p-4 transition ${
                  unlocked
                    ? "border-[#FACC15]/40 bg-[#FACC15]/[0.06]"
                    : "border-white/[0.07] bg-[#111114]/70 opacity-75"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      unlocked
                        ? "bg-[#FACC15]/20 text-[#FACC15]"
                        : "bg-white/[0.06] text-zinc-500"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  {unlocked ? (
                    <Check className="h-4 w-4 text-[#C8FF00]" />
                  ) : (
                    <Lock className="h-4 w-4 text-zinc-600" />
                  )}
                </div>
                <div className="mt-3 font-display text-xl font-bold uppercase text-white">
                  {b.name}
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">{b.description}</p>
                <div className="mt-3 pt-2 border-t border-white/[0.06] flex items-center justify-between font-mono text-[10px]">
                  <span className="text-zinc-500">{b.requirementLabel}</span>
                  <span className="text-[#FACC15]">+{b.rewardCoins} RC</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
