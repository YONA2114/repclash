"use client";

import { useState } from "react";
import {
  Bot,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  Swords,
  Users,
  Zap,
} from "lucide-react";
import { CATEGORIES, CATEGORY_LIST, MODE_LIST, MODES } from "@/lib/catalog";
import type {
  BattleModeId,
  BotDifficulty,
  CategoryId,
  MatchRoom,
} from "@/types/game";

interface QueuePanelProps {
  category: CategoryId;
  mode: BattleModeId;
  onCategoryChange: (c: CategoryId) => void;
  onModeChange: (m: BattleModeId) => void;
  waitingRoom: MatchRoom | null;
  waitSeconds: number;
  busy: boolean;
  error: string;
  onFindMatch: () => void;
  onCancelQueue: () => void;
  onCreatePrivate: () => void;
  onJoinPrivate: (code: string) => void;
  onBattleAiNow: (difficulty: BotDifficulty) => void;
}

export function QueuePanel({
  category,
  mode,
  onCategoryChange,
  onModeChange,
  waitingRoom,
  waitSeconds,
  busy,
  error,
  onFindMatch,
  onCancelQueue,
  onCreatePrivate,
  onJoinPrivate,
  onBattleAiNow,
}: QueuePanelProps) {
  const [joinCode, setJoinCode] = useState("");
  const [difficulty, setDifficulty] = useState<BotDifficulty>("athlete");
  const [copied, setCopied] = useState(false);

  const catMeta = CATEGORIES[category];
  const modeMeta = MODES[mode];

  const copyInvite = async () => {
    if (!waitingRoom) return;
    const url = `${window.location.origin}/arena?room=${waitingRoom.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (waitingRoom) {
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-white/[0.1] bg-[#111114] p-7 text-center shadow-2xl">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#C8FF00]/15 text-[#C8FF00]">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
        <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-white">
          {waitingRoom.isPrivate ? "Room Created · Waiting For Rival" : "Searching Live Matchmaking..."}
        </h2>
        <p className="mt-2 text-sm text-zinc-400">
          {catMeta.name} · {modeMeta.name} ·{" "}
          <span className="font-mono text-white tabular-nums">{waitSeconds}s</span> elapsed
        </p>

        <div className="mt-6 rounded-2xl border border-white/[0.08] bg-[#09090B] p-5">
          <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-500">
            Room Invite Code
          </div>
          <div className="mt-1 flex items-center justify-center gap-3">
            <span className="font-mono text-4xl font-bold tracking-[0.22em] text-[#C8FF00]">
              {waitingRoom.code}
            </span>
            <button
              type="button"
              onClick={() => void copyInvite()}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-white hover:border-[#C8FF00]/50 transition"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#C8FF00]" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Share Link
                </>
              )}
            </button>
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            Any friend on another phone or laptop who enters this code or opens the link joins your live battle immediately.
          </p>
        </div>

        {/* Instant AI Challenger fallback */}
        <div className="mt-6 rounded-2xl border border-[#FF5A36]/25 bg-[#FF5A36]/[0.06] p-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-left">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                <Bot className="h-4 w-4 text-[#FF5A36]" />
                Battle an AI Challenger now
              </div>
              <p className="text-xs text-zinc-400">
                No need to wait — labeled AI rival with realistic live rep pace.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as BotDifficulty)}
                className="rounded-lg border border-white/15 bg-[#09090B] px-2.5 py-2 text-xs font-mono text-white"
              >
                <option value="rookie">Rookie AI</option>
                <option value="athlete">Athlete AI</option>
                <option value="apex">Apex AI</option>
              </select>
              <button
                type="button"
                onClick={() => onBattleAiNow(difficulty)}
                disabled={busy}
                className="rounded-xl bg-[#FF5A36] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#ff6d4d] transition disabled:opacity-50"
              >
                Start Now
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onCancelQueue}
          className="mt-5 text-xs font-medium text-zinc-400 hover:text-white underline underline-offset-4"
        >
          Cancel & return to lobby
        </button>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
      {/* Left: Category & Mode Selection */}
      <div className="space-y-6">
        <section className="rounded-3xl border border-white/[0.08] bg-[#111114] p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
              1. Pick Category
            </h2>
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              Discipline
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {CATEGORY_LIST.map((cat) => {
              const selected = cat.id === category;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onCategoryChange(cat.id)}
                  className={`rounded-2xl border p-4 text-left transition-all last:sm:col-span-2 ${
                    selected
                      ? "bg-white/[0.05] shadow-lg"
                      : "border-white/[0.08] bg-[#09090B]/70 hover:border-white/20"
                  }`}
                  style={
                    selected
                      ? { borderColor: cat.accent }
                      : undefined
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xl font-bold uppercase tracking-wide text-white">
                      {cat.shortName}
                    </span>
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: cat.accent }}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                    {cat.tagline}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-3xl border border-white/[0.08] bg-[#111114] p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
              2. Pick Battle Mode
            </h2>
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              Ruleset
            </span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {MODE_LIST.map((m) => {
              const selected = m.id === mode;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onModeChange(m.id)}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    selected
                      ? "border-[#C8FF00] bg-[#C8FF00]/10"
                      : "border-white/[0.08] bg-[#09090B]/70 hover:border-white/20"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-lg font-bold uppercase text-white">
                      {m.shortName}
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[#FACC15]">
                      {m.rewardMultiplier}x
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-400 leading-snug">
                    {m.tagline}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Right: Action Card */}
      <div className="flex flex-col gap-4">
        <div className="rounded-3xl border border-white/[0.1] bg-[#111114] p-6 shadow-2xl">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-400">
              Ready To Drop In
            </span>
            <span
              className="rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase"
              style={{
                backgroundColor: catMeta.accentMuted,
                color: catMeta.accent,
              }}
            >
              {catMeta.shortName} · {modeMeta.shortName}
            </span>
          </div>

          <h3 className="mt-3 font-display text-3xl font-extrabold uppercase tracking-wide text-white">
            {modeMeta.name}
          </h3>
          <ul className="mt-3 space-y-2">
            {modeMeta.rules.map((r) => (
              <li key={r} className="flex items-start gap-2 text-xs text-zinc-300">
                <Zap className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#C8FF00]" />
                {r}
              </li>
            ))}
          </ul>

          <div className="mt-4 rounded-xl border border-white/[0.06] bg-[#09090B] p-3 text-xs text-zinc-400">
            <span className="font-semibold text-zinc-200">Camera Setup:</span>{" "}
            {catMeta.setupTip}
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-[#FF5A36]/40 bg-[#FF5A36]/10 px-3.5 py-2 text-xs text-[#FF5A36]">
              {error}
            </div>
          )}

          {mode === "private" ? (
            <button
              type="button"
              onClick={onCreatePrivate}
              disabled={busy}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#C8FF00] px-5 py-3.5 text-sm font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] transition disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Create Private Room
            </button>
          ) : (
            <button
              type="button"
              onClick={onFindMatch}
              disabled={busy}
              className="mt-5 animate-pulse-glow flex w-full items-center justify-center gap-2 rounded-2xl bg-[#C8FF00] px-5 py-3.5 text-sm font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] transition disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Swords className="h-4 w-4" />
              )}
              Find Live Match
            </button>
          )}
        </div>

        {/* Join Private Room Card */}
        <div className="rounded-3xl border border-white/[0.08] bg-[#111114] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white mb-3">
            <Users className="h-4 w-4 text-[#00D8FF]" />
            Join Friend With Code
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (joinCode.trim().length >= 4) onJoinPrivate(joinCode.trim().toUpperCase());
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
                placeholder="ABC123"
                className="w-full rounded-xl border border-white/[0.1] bg-[#09090B] pl-9 pr-3 py-2.5 font-mono text-sm uppercase tracking-[0.2em] text-white placeholder:text-zinc-600 focus:border-[#00D8FF] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={busy || joinCode.trim().length < 4}
              className="rounded-xl bg-[#00D8FF] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#3ee4ff] transition disabled:opacity-40"
            >
              Join
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
