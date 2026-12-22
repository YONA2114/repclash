"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Clock,
  Flag,
  Flame,
  Loader2,
  Shield,
  Swords,
  Zap,
} from "lucide-react";
import { CATEGORIES, MODES } from "@/lib/catalog";
import { sfx } from "@/lib/sound";
import { MatchResultsModal } from "@/components/MatchResultsModal";
import { OpponentArena } from "@/components/OpponentArena";
import { usePlayer } from "@/components/PlayerProvider";
import { PoseViewport } from "@/components/PoseViewport";
import { QueuePanel } from "@/components/QueuePanel";
import type {
  BattleModeId,
  BotDifficulty,
  CategoryId,
  MatchRoom,
  PoseEngineSnapshot,
  TrackingSource,
} from "@/types/game";

function ArenaContent() {
  const params = useSearchParams();
  const { profile, hydrated, activeTheme, activeTitle, recordMatchResult } =
    usePlayer();

  const initialCat = (params.get("cat") as CategoryId) || "squats";
  const initialMode = (params.get("mode") as BattleModeId) || "blitz";
  const urlRoomCode = params.get("room");

  const [category, setCategory] = useState<CategoryId>(
    CATEGORIES[initialCat] ? initialCat : "squats"
  );
  const [mode, setMode] = useState<BattleModeId>(
    MODES[initialMode] ? initialMode : "blitz"
  );

  const [room, setRoom] = useState<MatchRoom | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [waitSeconds, setWaitSeconds] = useState(0);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [source, setSource] = useState<TrackingSource>("camera");
  const [resetSignal, setResetSignal] = useState(0);
  const [mySnap, setMySnap] = useState<PoseEngineSnapshot | null>(null);

  const [resultSummary, setResultSummary] = useState<{
    result: "WIN" | "LOSS" | "DRAW";
    reason: string;
    coinsEarned: number;
    xpEarned: number;
    eloDelta: number;
    leveledUp: boolean;
    newLevel: number;
    unlockedBadges: string[];
    opponentName: string;
    opponentScore: number;
  } | null>(null);

  const snapRef = useRef<PoseEngineSnapshot | null>(null);
  const sourceRef = useRef<TrackingSource>("camera");
  const recordedRoomRef = useRef<string | null>(null);
  const lastCountdownBeepRef = useRef<number>(-1);
  const enduranceLastRepRef = useRef<number>(0);
  const [enduranceLastRepAt, setEnduranceLastRepAt] = useState<number>(0);
  const enduranceFailedRef = useRef<boolean>(false);
  const prevTotalRepsRef = useRef<number>(0);

  useEffect(() => {
    sourceRef.current = source;
  }, [source]);

  const buildPlayerPayload = useCallback(
    () => ({
      playerId: profile.playerId,
      name: profile.name,
      avatarColor: profile.avatarColor,
      title: activeTitle.label,
      elo: profile.elo,
      level: profile.level,
      source: sourceRef.current,
      skeletonColor: activeTheme.boneColor,
    }),
    [profile, activeTitle.label, activeTheme.boneColor]
  );

  const joinRoomByCode = useCallback(
    async (code: string) => {
      setBusy(true);
      setError("");
      try {
        const res = await fetch("/api/matchmaking/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, player: buildPlayerPayload() }),
        });
        const data = (await res.json()) as { room?: MatchRoom; error?: string };
        if (!res.ok || !data.room) {
          setError(data.error || "Unable to join room.");
          return;
        }
        setCategory(data.room.category);
        setMode(data.room.mode);
        setRoom(data.room);
        setResultSummary(null);
        recordedRoomRef.current = null;
        setResetSignal((n) => n + 1);
      } catch {
        setError("Network error while joining room.");
      } finally {
        setBusy(false);
      }
    },
    [buildPlayerPayload]
  );

  // Auto-join from invite URL (?room=XXXXXX) once profile hydrates
  const autoJoinedRef = useRef(false);
  useEffect(() => {
    if (hydrated && urlRoomCode && !autoJoinedRef.current && !room) {
      autoJoinedRef.current = true;
      void joinRoomByCode(urlRoomCode.toUpperCase());
    }
  }, [hydrated, urlRoomCode, room, joinRoomByCode]);

  const handleFindMatch = async () => {
    setBusy(true);
    setError("");
    setWaitSeconds(0);
    try {
      const res = await fetch("/api/matchmaking/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "queue",
          category,
          mode,
          player: buildPlayerPayload(),
        }),
      });
      const data = (await res.json()) as {
        room?: MatchRoom;
        matched?: boolean;
        error?: string;
      };
      if (!res.ok || !data.room) {
        setError(data.error || "Matchmaking failed.");
        return;
      }
      if (data.matched) sfx.matchFound(profile.soundEnabled);
      setRoom(data.room);
      setResultSummary(null);
      recordedRoomRef.current = null;
      setResetSignal((n) => n + 1);
    } catch {
      setError("Network error reaching matchmaking server.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePrivate = async () => {
    setBusy(true);
    setError("");
    setWaitSeconds(0);
    try {
      const res = await fetch("/api/matchmaking/room", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          mode: "blitz",
          player: buildPlayerPayload(),
        }),
      });
      const data = (await res.json()) as { room?: MatchRoom; error?: string };
      if (!res.ok || !data.room) {
        setError(data.error || "Failed to create room.");
        return;
      }
      setRoom(data.room);
      setResultSummary(null);
      recordedRoomRef.current = null;
      setResetSignal((n) => n + 1);
    } catch {
      setError("Network error creating private room.");
    } finally {
      setBusy(false);
    }
  };

  const handleBattleAiNow = async (difficulty: BotDifficulty) => {
    if (!room) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/matchmaking/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bot",
          code: room.code,
          difficulty,
        }),
      });
      const data = (await res.json()) as { room?: MatchRoom; error?: string };
      if (res.ok && data.room) {
        sfx.matchFound(profile.soundEnabled);
        setRoom(data.room);
        setResetSignal((n) => n + 1);
      } else {
        setError(data.error || "Could not launch AI challenger.");
      }
    } catch {
      setError("Network error launching AI challenger.");
    } finally {
      setBusy(false);
    }
  };

  const handleCancelQueue = async () => {
    if (room) {
      await fetch(`/api/matchmaking/queue?code=${room.code}`, {
        method: "DELETE",
      }).catch(() => {});
    }
    setRoom(null);
    setResultSummary(null);
    setWaitSeconds(0);
  };

  const handleForfeit = async () => {
    if (!room) return;
    try {
      const res = await fetch("/api/matchmaking/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: room.code,
          playerId: profile.playerId,
          forfeited: true,
        }),
      });
      const data = (await res.json()) as { room?: MatchRoom };
      if (data.room) setRoom(data.room);
    } catch {
      setRoom(null);
    }
  };

  const onSnapshot = useCallback((snap: PoseEngineSnapshot) => {
    snapRef.current = snap;
    if (snap.totalReps > prevTotalRepsRef.current) {
      prevTotalRepsRef.current = snap.totalReps;
      const now = Date.now();
      enduranceLastRepRef.current = now;
      setEnduranceLastRepAt(now);
    }
    setMySnap(snap);
  }, []);

  // Wait elapsed counter while searching
  useEffect(() => {
    if (!room || room.status !== "waiting") return;
    const t = setInterval(() => setWaitSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [room]);

  // Smooth local clock tick + countdown SFX + Endurance check
  useEffect(() => {
    if (!room || room.status === "waiting" || room.status === "finished") return;
    const t = setInterval(() => {
      const now = Date.now();
      setClockNow(now);

      if (room.status === "countdown" && room.startedAt) {
        const secsLeft = Math.ceil((room.startedAt - now) / 1000);
        if (secsLeft >= 0 && secsLeft <= 3 && secsLeft !== lastCountdownBeepRef.current) {
          lastCountdownBeepRef.current = secsLeft;
          sfx.countdown(profile.soundEnabled, secsLeft === 0);
        }
        if (secsLeft <= 0) {
          enduranceLastRepRef.current = now;
          setEnduranceLastRepAt(now);
          enduranceFailedRef.current = false;
          prevTotalRepsRef.current = 0;
        }
      }

      if (
        room.status === "active" &&
        room.mode === "endurance" &&
        room.startedAt &&
        !enduranceFailedRef.current
      ) {
        const elapsedSec = (now - room.startedAt) / 1000;
        const allowedSec = Math.max(2.2, 6.5 - Math.floor(elapsedSec / 15) * 0.65);
        if ((now - enduranceLastRepRef.current) / 1000 > allowedSec) {
          enduranceFailedRef.current = true;
          void fetch("/api/matchmaking/state", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              code: room.code,
              playerId: profile.playerId,
              failedEndurance: true,
            }),
          });
        }
      }
    }, 100);
    return () => clearInterval(t);
  }, [room, profile.playerId, profile.soundEnabled]);

  // Room Polling & State Push Loop
  useEffect(() => {
    if (!room || room.status === "finished") return;

    let cancelled = false;
    const intervalMs = room.status === "active" ? 550 : 900;

    const timer = setInterval(async () => {
      if (cancelled) return;
      try {
        if (room.status === "active" && snapRef.current) {
          const s = snapRef.current;
          const res = await fetch("/api/matchmaking/state", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              code: room.code,
              playerId: profile.playerId,
              squats: s.squats,
              situps: s.situps,
              totalReps: s.totalReps,
              score: s.weightedScore,
              perfectReps: s.perfectReps,
              combo: s.combo,
              avgFormPct: s.avgFormPct,
              rpm: s.rpm,
              phase: s.phase,
              currentExercise: s.exercise,
              depthPct: s.depthPct,
              compactPose: s.compactPose,
              source: sourceRef.current,
            }),
          });
          const data = (await res.json()) as { room?: MatchRoom };
          if (!cancelled && data.room) {
            setRoom(data.room);
          }
        } else {
          const res = await fetch(`/api/matchmaking/room?code=${room.code}`);
          const data = (await res.json()) as { room?: MatchRoom };
          if (!cancelled && data.room) {
            if (
              room.status === "waiting" &&
              data.room.status !== "waiting"
            ) {
              sfx.matchFound(profile.soundEnabled);
            }
            setRoom(data.room);
          }
        }
      } catch {
        // transient poll error ignored
      }
    }, intervalMs);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [room, profile.playerId, profile.soundEnabled]);

  // Finalize match & grant rewards once
  useEffect(() => {
    if (!room || room.status !== "finished") return;
    if (recordedRoomRef.current === room.code) return;
    recordedRoomRef.current = room.code;

    const me = room.players.find((p) => p.playerId === profile.playerId);
    const opp = room.players.find((p) => p.playerId !== profile.playerId);
    const resOutcome: "WIN" | "LOSS" | "DRAW" =
      room.winnerId === null
        ? "DRAW"
        : room.winnerId === profile.playerId
          ? "WIN"
          : "LOSS";

    if (resOutcome === "WIN") sfx.victory(profile.soundEnabled);
    else if (resOutcome === "LOSS") sfx.defeat(profile.soundEnabled);

    const s = snapRef.current;
    const summary = recordMatchResult({
      category: room.category,
      mode: room.mode,
      opponentName: opp?.name ?? "Opponent",
      opponentElo: opp?.elo ?? 1100,
      opponentIsBot: Boolean(opp?.isBot),
      myScore: s?.weightedScore ?? me?.score ?? 0,
      opponentScore: opp?.score ?? 0,
      squats: s?.squats ?? me?.squats ?? 0,
      situps: s?.situps ?? me?.situps ?? 0,
      perfectReps: s?.perfectReps ?? me?.perfectReps ?? 0,
      bestCombo: s?.bestCombo ?? me?.combo ?? 0,
      avgFormPct: s?.avgFormPct ?? me?.avgFormPct ?? 100,
      result: resOutcome,
      source: sourceRef.current,
    });

    setResultSummary({
      ...summary,
      result: resOutcome,
      reason: room.winReason || "Match completed",
      opponentName: opp?.name ?? "Opponent",
      opponentScore: opp?.score ?? 0,
    });
  }, [room, profile.playerId, profile.soundEnabled, recordMatchResult]);

  const opponent = useMemo(
    () => room?.players.find((p) => p.playerId !== profile.playerId) ?? null,
    [room, profile.playerId]
  );

  const myScore = mySnap?.weightedScore ?? 0;
  const myReps = mySnap?.totalReps ?? 0;
  const oppScore = opponent?.score ?? 0;

  const tugTotal = Math.max(100, myScore + oppScore);
  const myTugPct =
    myScore === 0 && oppScore === 0
      ? 50
      : Math.max(10, Math.min(90, Math.round((myScore / tugTotal) * 100)));

  const countdownSec =
    room?.status === "countdown" && room.startedAt
      ? Math.max(0, Math.ceil((room.startedAt - clockNow) / 1000))
      : 0;

  const remainingSec =
    room?.status === "active" && room.endsAt
      ? Math.max(0, Math.ceil((room.endsAt - clockNow) / 1000))
      : null;

  const enduranceWindowLeft = useMemo(() => {
    if (!room || room.status !== "active" || room.mode !== "endurance" || !room.startedAt) {
      return null;
    }
    const elapsedSec = Math.max(0, (clockNow - room.startedAt) / 1000);
    const allowedSec = Math.max(2.2, 6.5 - Math.floor(elapsedSec / 15) * 0.65);
    const left = Math.max(0, allowedSec - (clockNow - (enduranceLastRepAt || room.startedAt)) / 1000);
    return { left, allowed: allowedSec };
  }, [room, clockNow, enduranceLastRepAt]);

  // Lobby or Waiting Queue
  if (!room || room.status === "waiting") {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] text-[#C8FF00]">
              <Swords className="h-3.5 w-3.5" /> Online Matchmaking
            </div>
            <h1 className="mt-1 font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide text-white">
              Battle Arena
            </h1>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#111114] px-4 py-2 text-xs font-mono text-zinc-400">
            <Shield className="h-3.5 w-3.5 text-[#00D8FF]" />
            <span>{profile.elo} ELO</span>
            <span className="text-white/20">·</span>
            <span>Sensitivity: {profile.sensitivity}</span>
          </div>
        </div>

        <QueuePanel
          category={category}
          mode={mode}
          onCategoryChange={setCategory}
          onModeChange={setMode}
          waitingRoom={room}
          waitSeconds={waitSeconds}
          busy={busy}
          error={error}
          onFindMatch={() => void handleFindMatch()}
          onCancelQueue={() => void handleCancelQueue()}
          onCreatePrivate={() => void handleCreatePrivate()}
          onJoinPrivate={(code) => void joinRoomByCode(code)}
          onBattleAiNow={(diff) => void handleBattleAiNow(diff)}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-4 space-y-4">
      {/* Top Battle Scoreboard HUD */}
      <div className="rounded-2xl sm:rounded-3xl border border-white/[0.1] bg-[#111114] p-3 sm:p-4 shadow-2xl">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
          {/* Player side */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#C8FF00] text-[#09090B] font-display font-extrabold text-lg">
              {myReps}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate font-semibold text-sm text-white">
                  {profile.name}
                </span>
                {(mySnap?.combo ?? 0) >= 3 && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-[#C8FF00]/20 px-2 py-0.5 text-[10px] font-mono font-bold text-[#C8FF00]">
                    <Flame className="h-2.5 w-2.5" /> {mySnap?.combo}x
                  </span>
                )}
              </div>
              <div className="font-display text-3xl sm:text-4xl font-extrabold leading-none text-[#C8FF00] tabular-nums">
                {myScore.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Center Clock / Target */}
          <div className="text-center px-3 sm:px-6">
            <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-400">
              {CATEGORIES[room.category].shortName} · {MODES[room.mode].shortName}
            </div>
            {remainingSec !== null ? (
              <div
                className={`mt-0.5 flex items-center justify-center gap-1.5 font-mono text-3xl sm:text-4xl font-bold tabular-nums leading-none ${
                  remainingSec <= 10 ? "text-[#FF5A36] animate-pulse" : "text-white"
                }`}
              >
                <Clock className="h-5 w-5 text-zinc-500 hidden sm:block" />
                {String(Math.floor(remainingSec / 60)).padStart(2, "0")}:
                {String(remainingSec % 60).padStart(2, "0")}
              </div>
            ) : room.targetReps ? (
              <div className="mt-0.5 font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums leading-none">
                FIRST TO {room.targetReps}
              </div>
            ) : enduranceWindowLeft ? (
              <div
                className={`mt-0.5 font-mono text-3xl font-bold tabular-nums leading-none ${
                  enduranceWindowLeft.left <= 1.8 ? "text-[#FF5A36]" : "text-[#00D8FF]"
                }`}
              >
                {enduranceWindowLeft.left.toFixed(1)}s
              </div>
            ) : (
              <div className="mt-0.5 font-display text-3xl font-extrabold text-white">
                {room.status === "countdown" ? `IN ${countdownSec}` : "LIVE"}
              </div>
            )}
          </div>

          {/* Opponent side */}
          <div className="flex items-center justify-end gap-3 min-w-0 text-right">
            <div className="min-w-0">
              <div className="flex items-center justify-end gap-2">
                <span className="truncate font-semibold text-sm text-white">
                  {opponent?.name ?? "Rival"}
                </span>
              </div>
              <div className="font-display text-3xl sm:text-4xl font-extrabold leading-none text-[#FF5A36] tabular-nums">
                {oppScore.toLocaleString()}
              </div>
            </div>
            <div className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FF5A36] text-white font-display font-extrabold text-lg">
              {opponent?.totalReps ?? 0}
            </div>
          </div>
        </div>

        {/* Tug-of-War Bar */}
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#FF5A36]/60 flex">
          <div
            className="h-full bg-[#C8FF00] transition-all duration-300"
            style={{ width: `${myTugPct}%` }}
          />
        </div>
      </div>

      {/* Countdown Banner */}
      {room.status === "countdown" && (
        <div className="rounded-3xl border border-[#C8FF00]/40 bg-[#C8FF00]/10 py-6 text-center">
          <div className="font-mono text-xs uppercase tracking-[0.25em] text-[#C8FF00]">
            Match Found · {opponent?.name ?? "Rival"} Locked In
          </div>
          <div className="font-display text-7xl sm:text-8xl font-extrabold text-white leading-none mt-1 tabular-nums">
            {countdownSec > 0 ? countdownSec : "CLASH!"}
          </div>
          <p className="mt-2 text-xs text-zinc-300">
            {CATEGORIES[room.category].setupTip}
          </p>
        </div>
      )}

      {/* Main Split Battle Stage */}
      <div className="grid gap-4 lg:grid-cols-[1.85fr_1fr] items-start">
        <div className="space-y-3">
          <PoseViewport
            category={room.category}
            sensitivity={profile.sensitivity}
            theme={activeTheme}
            soundEnabled={profile.soundEnabled}
            active={room.status === "active"}
            resetSignal={resetSignal}
            initialSource={source}
            onSourceChange={setSource}
            onSnapshot={onSnapshot}
          />

          {/* Player Personal Rep Strip */}
          <div className="grid grid-cols-4 gap-2.5">
            <div className="rounded-2xl border border-white/[0.08] bg-[#111114] px-3 py-2.5 text-center">
              <div className="font-display text-2xl font-extrabold text-white tabular-nums leading-none">
                {mySnap?.squats ?? 0}
              </div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mt-1">
                Squats
              </div>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#111114] px-3 py-2.5 text-center">
              <div className="font-display text-2xl font-extrabold text-white tabular-nums leading-none">
                {mySnap?.situps ?? 0}
              </div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mt-1">
                Sit-Ups
              </div>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#111114] px-3 py-2.5 text-center">
              <div className="font-display text-2xl font-extrabold text-[#00D8FF] tabular-nums leading-none">
                {mySnap?.avgFormPct ?? 100}%
              </div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mt-1">
                Form
              </div>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#111114] px-3 py-2.5 text-center">
              <div className="font-display text-2xl font-extrabold text-[#FACC15] tabular-nums leading-none">
                {mySnap?.rpm ?? 0}
              </div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mt-1">
                RPM
              </div>
            </div>
          </div>
        </div>

        {/* Right rail: Opponent live skeleton mirror + controls */}
        <div className="space-y-3">
          <OpponentArena
            opponent={opponent}
            myScore={myScore}
            myReps={myReps}
            targetReps={room.targetReps}
          />

          {room.category === "hybrid" && (
            <div className="rounded-2xl border border-[#00D8FF]/30 bg-[#00D8FF]/10 px-4 py-3 flex items-center justify-between">
              <div className="text-xs text-zinc-200 font-medium flex items-center gap-2">
                <Zap className="h-4 w-4 text-[#00D8FF]" />
                Next Switch ({mySnap?.targetExercise === "squat" ? "Squats" : "Sit-Ups"})
              </div>
              <span className="font-mono text-sm font-bold text-[#00D8FF] tabular-nums">
                {mySnap?.hybridSwitchProgress ?? 0}/10
              </span>
            </div>
          )}

          {room.mode === "endurance" && enduranceWindowLeft && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#111114] px-4 py-3">
              <div className="flex justify-between text-[11px] font-mono mb-1.5">
                <span className="text-zinc-400">PACE CLOCK</span>
                <span className="text-white font-bold tabular-nums">
                  {enduranceWindowLeft.left.toFixed(1)}s / {enduranceWindowLeft.allowed.toFixed(1)}s
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-100"
                  style={{
                    width: `${Math.min(100, (enduranceWindowLeft.left / enduranceWindowLeft.allowed) * 100)}%`,
                    backgroundColor:
                      enduranceWindowLeft.left <= 1.8 ? "#FF5A36" : "#00D8FF",
                  }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#111114] px-4 py-3">
            <div className="text-[11px] font-mono text-zinc-500">
              ROOM <span className="text-zinc-200 font-bold">{room.code}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleForfeit()}
              className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-[#FF5A36] transition"
            >
              <Flag className="h-3.5 w-3.5" />
              Forfeit
            </button>
          </div>
        </div>
      </div>

      {/* Results Modal */}
      {room.status === "finished" && resultSummary && (
        <MatchResultsModal
          result={resultSummary.result}
          reason={resultSummary.reason}
          category={room.category}
          mode={room.mode}
          opponentName={resultSummary.opponentName}
          opponentScore={resultSummary.opponentScore}
          myScore={myScore}
          squats={mySnap?.squats ?? 0}
          situps={mySnap?.situps ?? 0}
          perfectReps={mySnap?.perfectReps ?? 0}
          avgFormPct={mySnap?.avgFormPct ?? 100}
          bestCombo={mySnap?.bestCombo ?? 0}
          coinsEarned={resultSummary.coinsEarned}
          xpEarned={resultSummary.xpEarned}
          eloDelta={resultSummary.eloDelta}
          leveledUp={resultSummary.leveledUp}
          newLevel={resultSummary.newLevel}
          unlockedBadges={resultSummary.unlockedBadges}
          onRematch={() => {
            setRoom(null);
            setResultSummary(null);
            void handleFindMatch();
          }}
          onNewLobby={() => {
            setRoom(null);
            setResultSummary(null);
            setWaitSeconds(0);
          }}
        />
      )}
    </div>
  );
}

export default function ArenaPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#C8FF00]" />
        </div>
      }
    >
      <ArenaContent />
    </Suspense>
  );
}
