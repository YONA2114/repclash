"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bot,
  Check,
  CheckSquare,
  Copy,
  KeyRound,
  Loader2,
  Play,
  Plus,
  Send,
  Swords,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import { CATEGORIES, CATEGORY_LIST, getInitials, MODE_LIST, MODES } from "@/lib/catalog";
import type {
  BattleModeId,
  BotDifficulty,
  CategoryId,
  FriendRecord,
  MatchRoom,
} from "@/types/game";

interface QueuePanelProps {
  categories: CategoryId[];
  mode: BattleModeId;
  maxPlayers: number;
  onCategoriesChange: (c: CategoryId[]) => void;
  onModeChange: (m: BattleModeId) => void;
  onMaxPlayersChange: (n: number) => void;
  waitingRoom: MatchRoom | null;
  currentPlayerId: string;
  waitSeconds: number;
  busy: boolean;
  error: string;
  isSignedIn: boolean;
  squadEnabled?: boolean;
  onFindMatch: () => void;
  onCancelQueue: () => void;
  onCreatePrivate: () => void;
  onJoinPrivate: (code: string) => void;
  onStartNow: () => void;
  onBattleAiNow: (difficulty: BotDifficulty, fillAll: boolean) => void;
}

export function QueuePanel({
  categories,
  mode,
  maxPlayers,
  onCategoriesChange,
  onModeChange,
  onMaxPlayersChange,
  waitingRoom,
  currentPlayerId,
  waitSeconds,
  busy,
  error,
  isSignedIn,
  squadEnabled = true,
  onFindMatch,
  onCancelQueue,
  onCreatePrivate,
  onJoinPrivate,
  onStartNow,
  onBattleAiNow,
}: QueuePanelProps) {
  const [joinCode, setJoinCode] = useState("");
  const [joinCodeError, setJoinCodeError] = useState("");
  const [difficulty, setDifficulty] = useState<BotDifficulty>("athlete");
  const [copied, setCopied] = useState(false);
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());
  const [autoLeft, setAutoLeft] = useState<number | null>(null);

  const autoStartAt = waitingRoom?.autoStartAt ?? null;
  useEffect(() => {
    if (!autoStartAt) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAutoLeft(null);
      return;
    }
    const tick = () => {
      setAutoLeft(Math.max(0, Math.ceil((autoStartAt - Date.now()) / 1000)));
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [autoStartAt]);

  const allIds = CATEGORY_LIST.map((c) => c.id);
  const allSelected = allIds.every((id) => categories.includes(id));

  const primaryCatMeta = CATEGORIES[categories[0] ?? "squats"];
  const modeMeta = MODES[mode];

  // Load accepted friends while inside a waiting room so host can invite with 1 click
  useEffect(() => {
    if (!waitingRoom || !isSignedIn) return;
    fetch("/api/friends", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { friends?: FriendRecord[] }) => {
        if (d.friends) setFriends(d.friends);
      })
      .catch(() => {});
  }, [waitingRoom, isSignedIn]);

  const toggleCategory = (id: CategoryId) => {
    if (categories.includes(id)) {
      if (categories.length <= 1) return; // keep at least 1 selected
      onCategoriesChange(categories.filter((c) => c !== id));
    } else {
      onCategoriesChange([...categories, id]);
    }
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      onCategoriesChange(["squats"]);
    } else {
      onCategoriesChange(allIds);
    }
  };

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

  const sendRoomInvite = async (friend: FriendRecord) => {
    if (!waitingRoom) return;
    setInvitedIds((prev) => new Set(prev).add(friend.userId));
    const pool = waitingRoom.exercisePool ?? [waitingRoom.category];
    const label =
      pool.length === 1
        ? CATEGORIES[pool[0]].shortName
        : `${pool.length} Exercises (Random)`;
    await fetch("/api/friends/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomCode: waitingRoom.code,
        toUserId: friend.userId,
        categoryLabel: label,
        mode: waitingRoom.mode,
        maxPlayers: waitingRoom.maxPlayers || 4,
      }),
    }).catch(() => {});
  };

  if (waitingRoom) {
    const roomMax = Math.max(2, Math.min(4, waitingRoom.maxPlayers || 2));
    const pool = waitingRoom.exercisePool ?? [waitingRoom.category];
    const emptySlots = Math.max(0, roomMax - waitingRoom.players.length);
    const canStart = waitingRoom.players.length >= 2;

    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-white/[0.1] bg-[#111114] p-6 sm:p-7 text-center shadow-2xl space-y-5">
        <div>
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#C8FF00]/15 text-[#C8FF00]">
            <Loader2 className="h-7 w-7 animate-spin" />
          </div>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-white">
            {waitingRoom.isPrivate
              ? `Private Lobby (${waitingRoom.players.length}/${roomMax})`
              : `Matchmaking (${waitingRoom.players.length}/${roomMax})`}
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-zinc-400">
            {MODES[waitingRoom.mode].name} ·{" "}
            <span className="font-mono text-white tabular-nums">{waitSeconds}s</span> elapsed
            {autoLeft !== null && (
              <span className="ml-2 font-mono font-bold text-[#00D8FF]">
                · Auto-starting in {autoLeft}s
              </span>
            )}
          </p>
        </div>

        {/* Selected Exercise Pool Pills */}
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {pool.map((cid) => (
            <span
              key={cid}
              className="rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase"
              style={{
                backgroundColor: CATEGORIES[cid].accentMuted,
                color: CATEGORIES[cid].accent,
              }}
            >
              {CATEGORIES[cid].shortName}
            </span>
          ))}
          {pool.length > 1 && (
            <span className="text-[11px] font-mono text-zinc-500 ml-1">
              · 1 picked randomly on start
            </span>
          )}
        </div>

        {/* Visual Player Slots (2 to 4 slots!) */}
        <div
          className={`grid gap-2.5 ${
            roomMax <= 2 ? "grid-cols-2 max-w-md mx-auto" : "grid-cols-2 sm:grid-cols-4"
          }`}
        >
          {Array.from({ length: roomMax }).map((_, idx) => {
            const p = waitingRoom.players[idx];
            if (p) {
              const isMe = p.playerId === currentPlayerId;
              return (
                <div
                  key={p.playerId}
                  className={`rounded-2xl border p-3.5 text-center ${
                    isMe
                      ? "border-[#C8FF00]/50 bg-[#C8FF00]/[0.07]"
                      : "border-[#00D8FF]/40 bg-[#09090B]"
                  }`}
                >
                  <div
                    className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl text-xs font-display font-extrabold text-[#09090B]"
                    style={{ backgroundColor: p.avatarColor }}
                  >
                    {p.isBot ? "AI" : p.avatarInitials}
                  </div>
                  <div className="mt-2 truncate text-xs font-bold text-white">
                    {p.name}
                  </div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    {isMe ? "READY (YOU)" : p.isBot ? "AI READY" : "JOINED"}
                  </div>
                </div>
              );
            }
            return (
              <div
                key={`empty-${idx}`}
                className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#09090B]/60 p-3.5 text-zinc-500"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.02]">
                  <UserPlus className="h-4 w-4 text-zinc-600" />
                </div>
                <div className="mt-2 text-[10px] font-mono uppercase tracking-wider">
                  Open Slot {idx + 1}
                </div>
              </div>
            );
          })}
        </div>

        {/* Room Code & Share Link */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#09090B] p-4">
          <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-500">
            Room Invite Code
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
            <span className="font-mono text-3xl sm:text-4xl font-bold tracking-[0.22em] text-[#C8FF00]">
              {waitingRoom.code}
            </span>
            <button
              type="button"
              onClick={() => void copyInvite()}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-white hover:border-[#C8FF00]/50 transition"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#C8FF00]" /> Copied Link
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Share Link
                </>
              )}
            </button>
          </div>
        </div>

        {/* Quick-Invite Friends Panel */}
        {isSignedIn && emptySlots > 0 && (
          <div className="rounded-2xl border border-[#00D8FF]/25 bg-[#00D8FF]/[0.05] p-4 text-left space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Users className="h-3.5 w-3.5 text-[#00D8FF]" />
                Invite Friends ({friends.length})
              </span>
              <Link href="/friends" className="text-[11px] font-mono text-[#00D8FF] hover:underline">
                Manage Friends →
              </Link>
            </div>
            {friends.length === 0 ? (
              <p className="text-[11px] text-zinc-400">
                Add friends on the Friends tab to send 1-click live invites right from here.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {friends.map((f) => {
                  const sent = invitedIds.has(f.userId);
                  const alreadyJoined = waitingRoom.players.some((p) => p.playerId === f.userId);
                  return (
                    <button
                      key={f.userId}
                      type="button"
                      disabled={sent || alreadyJoined}
                      onClick={() => void sendRoomInvite(f)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#09090B] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#00D8FF]/50 disabled:opacity-50 transition"
                    >
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-md text-[9px] font-bold text-[#09090B]"
                        style={{ backgroundColor: f.avatarColor }}
                      >
                        {getInitials(f.name)}
                      </span>
                      <span>{f.name}</span>
                      {alreadyJoined ? (
                        <Check className="h-3 w-3 text-[#C8FF00]" />
                      ) : sent ? (
                        <span className="text-[10px] font-mono text-[#00D8FF]">Sent</span>
                      ) : (
                        <Send className="h-3 w-3 text-[#00D8FF]" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Start Now (when >= 2 humans joined) */}
        {canStart && (
          <button
            type="button"
            onClick={onStartNow}
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#C8FF00] px-5 py-3.5 text-sm font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] transition disabled:opacity-50"
          >
            <Play className="h-4 w-4 fill-current" />
            Start Battle Now ({waitingRoom.players.length} Players)
          </button>
        )}

        {/* AI Fill Controls */}
        <div className="rounded-2xl border border-[#FF5A36]/25 bg-[#FF5A36]/[0.06] p-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-left">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                <Bot className="h-4 w-4 text-[#FF5A36]" />
                Fill {emptySlots === 1 ? "1 Open Slot" : `${emptySlots} Open Slots`} With AI
              </div>
              <p className="text-xs text-zinc-400">
                Launch immediately against {roomMax}-player AI challengers.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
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
                onClick={() => onBattleAiNow(difficulty, true)}
                disabled={busy}
                className="rounded-xl bg-[#FF5A36] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#ff6d4d] transition disabled:opacity-50"
              >
                {emptySlots > 1 ? `Fill ${roomMax}P & Start` : "Start Now"}
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onCancelQueue}
          className="w-full sm:w-auto rounded-2xl border border-white/15 bg-white/[0.04] px-6 py-3 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:border-white/30 hover:bg-white/[0.08] hover:text-white active:scale-[0.98] transition"
        >
          Cancel & Return To Lobby
        </button>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
      {/* Left: Exercise Pool, Mode & Size Selection */}
      <div className="space-y-6">
        <section className="rounded-3xl border border-white/[0.08] bg-[#111114] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white leading-none">
                1. Exercise Pool
              </h2>
              <p className="mt-1 text-[11px] text-zinc-400">
                Select one, several, or all — faster matchmaking picks 1 randomly!
              </p>
            </div>
            <button
              type="button"
              onClick={toggleSelectAll}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-mono font-bold uppercase tracking-wider transition ${
                allSelected
                  ? "border-[#C8FF00] bg-[#C8FF00]/15 text-[#C8FF00]"
                  : "border-white/15 bg-[#09090B] text-zinc-300 hover:border-white/30"
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" />
              {allSelected ? "All Selected" : "Select All"}
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {CATEGORY_LIST.map((cat) => {
              const selected = categories.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleCategory(cat.id)}
                  className={`rounded-2xl border p-4 text-left transition-all last:sm:col-span-2 ${
                    selected
                      ? "bg-white/[0.06] shadow-lg"
                      : "border-white/[0.08] bg-[#09090B]/70 hover:border-white/20 opacity-80"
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
                      className="flex h-5 w-5 items-center justify-center rounded-md border transition"
                      style={
                        selected
                          ? { backgroundColor: cat.accent, borderColor: cat.accent }
                          : { borderColor: "rgba(255,255,255,0.2)" }
                      }
                    >
                      {selected && <Check className="h-3.5 w-3.5 text-[#09090B] stroke-[3]" />}
                    </span>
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
              2. Battle Mode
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

        <section className="rounded-3xl border border-white/[0.08] bg-[#111114] p-5 sm:p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
              3. Lobby Size
            </h2>
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              Up To 4 Max
            </span>
          </div>
          <div className={`grid gap-2.5 ${squadEnabled ? "grid-cols-3" : "grid-cols-1"}`}>
            {(squadEnabled ? [2, 3, 4] : [2]).map((size) => {
              const active = Math.max(2, Math.min(4, maxPlayers)) === size;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => onMaxPlayersChange(size)}
                  className={`rounded-2xl border p-3.5 text-center transition ${
                    active
                      ? "border-[#00D8FF] bg-[#00D8FF]/12 text-white"
                      : "border-white/[0.08] bg-[#09090B]/70 text-zinc-400 hover:border-white/20"
                  }`}
                >
                  <div className="font-display text-xl sm:text-2xl font-extrabold leading-none">
                    {size === 2 ? "1v1 (2P)" : size === 3 ? "Trio (3P)" : "Squad (4P)"}
                  </div>
                  <div className="mt-1 text-[10px] font-mono text-zinc-400">
                    {size === 2
                      ? "Head-to-head"
                      : mode === "private"
                        ? `Up to ${size} friends`
                        : `${size}-player online`}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Right: Action Card */}
      <div className="flex flex-col gap-4">
        <div className="rounded-3xl border border-white/[0.1] bg-[#111114] p-6 shadow-2xl">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-400">
              Ready To Drop In
            </span>
            <span
              className="rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase"
              style={{
                backgroundColor: primaryCatMeta.accentMuted,
                color: primaryCatMeta.accent,
              }}
            >
              {allSelected
                ? "All 5 · Random"
                : categories.length > 1
                  ? `${categories.length} Selected · Random`
                  : primaryCatMeta.shortName}
            </span>
          </div>

          <h3 className="mt-3 font-display text-3xl font-extrabold uppercase tracking-wide text-white">
            {modeMeta.name} · {maxPlayers}P
          </h3>
          <ul className="mt-3 space-y-2">
            {modeMeta.rules.map((r) => (
              <li key={r} className="flex items-start gap-2 text-xs text-zinc-300">
                <Zap className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#C8FF00]" />
                {r}
              </li>
            ))}
            {categories.length > 1 && (
              <li className="flex items-start gap-2 text-xs text-[#00D8FF]">
                <Zap className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#00D8FF]" />
                Matches any player with an overlapping exercise & randomly chooses 1 move!
              </li>
            )}
          </ul>

          <div className="mt-4 rounded-xl border border-white/[0.06] bg-[#09090B] p-3 text-xs text-zinc-400">
            <span className="font-semibold text-zinc-200">Camera Setup:</span>{" "}
            {categories.length > 1
              ? "One chosen exercise displays during the 4s countdown so you can align cleanly."
              : primaryCatMeta.setupTip}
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
              Create {maxPlayers}P Private Room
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
              Find {maxPlayers === 2 ? "1v1" : maxPlayers === 3 ? "3P Trio" : "4P Squad"} Match
            </button>
          )}
        </div>

        {/* Join Friend With Code Card */}
        <div className="rounded-3xl border border-white/[0.08] bg-[#111114] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Users className="h-4 w-4 text-[#00D8FF]" />
              Join Friend With Code
            </div>
            <Link href="/friends" className="text-[11px] font-mono text-[#00D8FF] hover:underline">
              Friends →
            </Link>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = joinCode.trim().toUpperCase();
              if (!/^[A-Z0-9]{4,8}$/.test(clean)) {
                setJoinCodeError("Enter a valid 4–6 character room code (letters & numbers).");
                return;
              }
              setJoinCodeError("");
              onJoinPrivate(clean);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
              <input
                value={joinCode}
                aria-invalid={Boolean(joinCodeError)}
                aria-describedby={joinCodeError ? "join-code-error" : undefined}
                onChange={(e) => {
                  setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6));
                  if (joinCodeError) setJoinCodeError("");
                }}
                placeholder="ABC123"
                className={`w-full rounded-xl border bg-[#09090B] pl-9 pr-3 py-2.5 font-mono text-sm uppercase tracking-[0.2em] text-white placeholder:text-zinc-600 focus:outline-none ${
                  joinCodeError
                    ? "border-[#FF5A36] focus:border-[#FF5A36]"
                    : "border-white/[0.1] focus:border-[#00D8FF]"
                }`}
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-[#00D8FF] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#3ee4ff] transition disabled:opacity-40"
            >
              Join
            </button>
          </form>
          {joinCodeError && (
            <p id="join-code-error" role="alert" className="text-[11px] font-medium text-[#FF5A36]">
              {joinCodeError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
