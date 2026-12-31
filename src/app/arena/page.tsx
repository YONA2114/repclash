"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import {
  Clock,
  Flag,
  Flame,
  Loader2,
  LogOut,
  Shield,
  Swords,
  Zap,
} from "lucide-react";
import { CATEGORIES, MODES } from "@/lib/catalog";
import { sfx } from "@/lib/sound";
import { usePlayer } from "@/components/PlayerProvider";
import { QueuePanel } from "@/components/QueuePanel";

// Code-split heavy battle engine, canvas mirror, and results modal out of the initial lobby bundle
const PoseViewport = dynamic(
  () => import("@/components/PoseViewport").then((m) => m.PoseViewport),
  {
    ssr: false,
    loading: () => (
      <div className="flex aspect-[3/4] sm:aspect-[16/10] w-full items-center justify-center rounded-3xl border border-white/[0.1] bg-[#09090B]">
        <Loader2 className="h-7 w-7 animate-spin text-[#C8FF00]" />
      </div>
    ),
  }
);
const OpponentArena = dynamic(
  () => import("@/components/OpponentArena").then((m) => m.OpponentArena),
  { ssr: false }
);
const MatchResultsModal = dynamic(
  () => import("@/components/MatchResultsModal").then((m) => m.MatchResultsModal),
  { ssr: false }
);
import type {
  BattleModeId,
  BotDifficulty,
  CategoryId,
  MatchRoom,
  PoseEngineSnapshot,
  TrackingSource,
} from "@/types/game";

interface FinalResultState {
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
  rankTier: string;
  rankMultiplier: number;
  rankedUp: boolean;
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
}

function ArenaContent() {
  const params = useSearchParams();
  const { profile, hydrated, authUser, activeTheme, activeTitle, flags, recordMatchResult } =
    usePlayer();

  const initialCat = (params.get("cat") as CategoryId) || "squats";
  const initialMode = (params.get("mode") as BattleModeId) || "blitz";
  const urlRoomCode = params.get("room");

  const [categories, setCategories] = useState<CategoryId[]>([
    CATEGORIES[initialCat] ? initialCat : "squats",
  ]);
  const [mode, setMode] = useState<BattleModeId>(
    MODES[initialMode] ? initialMode : "blitz"
  );
  const [maxPlayers, setMaxPlayers] = useState<number>(
    initialMode === "private" ? 4 : 2
  );

  const [room, setRoom] = useState<MatchRoom | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [waitSeconds, setWaitSeconds] = useState(0);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [source, setSource] = useState<TrackingSource>("camera");
  const [resetSignal, setResetSignal] = useState(0);
  const [mySnap, setMySnap] = useState<PoseEngineSnapshot | null>(null);
  const [enduranceLastRepAt, setEnduranceLastRepAt] = useState<number>(0);
  const [matchPlayerId, setMatchPlayerId] = useState<string | null>(null);
  const [resultSummary, setResultSummary] = useState<FinalResultState | null>(null);
  const [syncState, setSyncState] = useState<"live" | "reconnecting" | "lost">("live");

  const roomRef = useRef<MatchRoom | null>(null);
  const roomEpochRef = useRef<number>(0);
  const matchPlayerIdRef = useRef<string | null>(null);
  const snapRef = useRef<PoseEngineSnapshot | null>(null);
  const sourceRef = useRef<TrackingSource>("camera");
  const recordedRoomRef = useRef<string | null>(null);
  const lastCountdownBeepRef = useRef<number>(-1);
  const enduranceLastRepRef = useRef<number>(0);
  const enduranceFailedRef = useRef<boolean>(false);
  const prevTotalRepsRef = useRef<number>(0);
  const timedFallbackRef = useRef<boolean>(false);
  const raceHitAtRef = useRef<number>(0);
  const raceFallbackRef = useRef<boolean>(false);
  const reqSeqRef = useRef<number>(0);
  const appliedSeqRef = useRef<number>(0);
  const inFlightSinceRef = useRef<number>(0);
  const lastPushAtRef = useRef<number>(0);
  const failCountRef = useRef<number>(0);
  const pushStateNowRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    sourceRef.current = source;
  }, [source]);

  const activePlayerId = matchPlayerId ?? profile.playerId;

  const resetMatchRefs = useCallback(() => {
    recordedRoomRef.current = null;
    lastCountdownBeepRef.current = -1;
    enduranceFailedRef.current = false;
    timedFallbackRef.current = false;
    raceHitAtRef.current = 0;
    raceFallbackRef.current = false;
    prevTotalRepsRef.current = 0;
    reqSeqRef.current = 0;
    appliedSeqRef.current = 0;
    inFlightSinceRef.current = 0;
    lastPushAtRef.current = 0;
    failCountRef.current = 0;
    setSyncState("live");
    const now = Date.now();
    enduranceLastRepRef.current = now;
    setEnduranceLastRepAt(now);
    snapRef.current = null;
    setMySnap(null);
  }, []);

  const mergeRoomMonotonic = useCallback((incoming: MatchRoom): MatchRoom => {
    const prev = roomRef.current;
    if (!prev || prev.code !== incoming.code) return incoming;
    const statusRank: Record<MatchRoom["status"], number> = {
      waiting: 0,
      matched: 1,
      countdown: 2,
      active: 3,
      finished: 4,
    };
    const nextStatus =
      statusRank[incoming.status] >= statusRank[prev.status]
        ? incoming.status
        : prev.status;

    const prevById = new Map(prev.players.map((p) => [p.playerId, p]));
    const mergedPlayers = incoming.players.map((p) => {
      const old = prevById.get(p.playerId);
      if (!old) return p;
      return {
        ...p,
        squats: Math.max(old.squats, p.squats),
        situps: Math.max(old.situps, p.situps),
        pushups: Math.max(old.pushups ?? 0, p.pushups ?? 0),
        totalReps: Math.max(old.totalReps, p.totalReps),
        score: Math.max(old.score, p.score),
        perfectReps: Math.max(old.perfectReps, p.perfectReps),
        forfeited: Boolean(old.forfeited || p.forfeited),
        failedEndurance: Boolean(old.failedEndurance || p.failedEndurance),
      };
    });

    return {
      ...incoming,
      status: nextStatus,
      players: mergedPlayers,
    };
  }, []);

  const finalizeMatch = useCallback(
    (
      currentRoom: MatchRoom,
      override?: { result: "WIN" | "LOSS" | "DRAW"; reason: string }
    ) => {
      if (recordedRoomRef.current === currentRoom.code) return;
      recordedRoomRef.current = currentRoom.code;

      const pid = matchPlayerIdRef.current ?? profile.playerId;
      const me = currentRoom.players.find((p) => p.playerId === pid);
      const others = currentRoom.players.filter((p) => p.playerId !== pid);
      const opp =
        [...others].sort((a, b) => b.score - a.score || b.totalReps - a.totalReps)[0] ??
        others[0];
      const s = snapRef.current;

      const myScoreVal = s?.weightedScore ?? me?.score ?? 0;
      const oppScoreVal = opp?.score ?? 0;
      const squatsVal = s?.squats ?? me?.squats ?? 0;
      const situpsVal = s?.situps ?? me?.situps ?? 0;
      const pushupsVal = s?.pushups ?? me?.pushups ?? 0;
      const perfectVal = s?.perfectReps ?? me?.perfectReps ?? 0;
      const comboVal = s?.bestCombo ?? me?.combo ?? 0;
      const formVal = s?.avgFormPct ?? me?.avgFormPct ?? 100;

      const standings = currentRoom.players
        .map((p) => ({
          playerId: p.playerId,
          name: p.name,
          score: p.playerId === pid ? myScoreVal : p.score,
          reps: p.playerId === pid ? squatsVal + situpsVal + pushupsVal : p.totalReps,
          isMe: p.playerId === pid,
          isBot: p.isBot,
          eliminated: Boolean(p.forfeited || p.failedEndurance),
        }))
        .sort((a, b) => b.score - a.score || b.reps - a.reps);

      let resOutcome: "WIN" | "LOSS" | "DRAW";
      if (override) {
        resOutcome = override.result;
      } else if (currentRoom.winnerIds && currentRoom.winnerIds.includes(pid) && currentRoom.winnerId === null) {
        resOutcome = "DRAW";
      } else if (currentRoom.winnerId === null) {
        resOutcome = "DRAW";
      } else if (currentRoom.winnerId === pid) {
        resOutcome = "WIN";
      } else {
        resOutcome = "LOSS";
      }

      if (resOutcome === "WIN") sfx.victory(profile.soundEnabled);
      else if (resOutcome === "LOSS") sfx.defeat(profile.soundEnabled);
      else sfx.draw(profile.soundEnabled);

      const summary = recordMatchResult({
        category: currentRoom.category,
        mode: currentRoom.mode,
        opponentName: opp?.name ?? "Opponent",
        opponentElo: opp?.elo ?? 1000,
        opponentIsBot: Boolean(opp?.isBot),
        myScore: myScoreVal,
        opponentScore: oppScoreVal,
        squats: squatsVal,
        situps: situpsVal,
        pushups: pushupsVal,
        perfectReps: perfectVal,
        bestCombo: comboVal,
        avgFormPct: formVal,
        result: resOutcome,
        source: sourceRef.current,
      });

      const rawReason = override?.reason || currentRoom.winReason || "";
      let reasonText = rawReason;
      if (!override && resOutcome === "LOSS") {
        if (rawReason === "Opponent forfeited") {
          reasonText = "You forfeited the battle";
        } else if (rawReason === "Outlasted opponent pace") {
          reasonText = "You missed the Endurance pace clock";
        } else if (rawReason.startsWith("Reached ")) {
          reasonText = `Opponent ${rawReason.charAt(0).toLowerCase()}${rawReason.slice(1)}`;
        } else if (!rawReason) {
          reasonText = "Outscored by opponent";
        }
      } else if (!reasonText) {
        reasonText =
          resOutcome === "LOSS"
            ? "Outscored by opponent"
            : resOutcome === "WIN"
              ? "Victory achieved"
              : "Tie match — both athletes finished level";
      }

      setResultSummary({
        ...summary,
        result: resOutcome,
        reason: reasonText,
        category: currentRoom.category,
        mode: currentRoom.mode,
        opponentName: opp?.name ?? "Opponent",
        opponentScore: oppScoreVal,
        myScore: myScoreVal,
        squats: squatsVal,
        situps: situpsVal,
        pushups: pushupsVal,
        perfectReps: perfectVal,
        avgFormPct: formVal,
        bestCombo: comboVal,
        standings,
      });

      // Mark local room finished so polling stops cleanly
      setRoom((prev) =>
        prev && prev.code === currentRoom.code
          ? { ...prev, status: "finished" }
          : prev
      );
    },
    [profile.playerId, profile.soundEnabled, recordMatchResult]
  );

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
        const payload = buildPlayerPayload();
        const res = await fetch("/api/matchmaking/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, player: payload }),
        });
        const data = (await res.json()) as { room?: MatchRoom; error?: string };
        if (!res.ok || !data.room) {
          setError(data.error || "Unable to join room.");
          return;
        }
        roomEpochRef.current += 1;
        matchPlayerIdRef.current = payload.playerId;
        setMatchPlayerId(payload.playerId);
        resetMatchRefs();
        setCategories(data.room.exercisePool?.length ? data.room.exercisePool : [data.room.category]);
        setMode(data.room.mode);
        setMaxPlayers(data.room.maxPlayers || 2);
        roomRef.current = data.room;
        setRoom(data.room);
        setResultSummary(null);
        setResetSignal((n) => n + 1);
      } catch {
        setError("Network error while joining room.");
      } finally {
        setBusy(false);
      }
    },
    [buildPlayerPayload, resetMatchRefs]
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
      const payload = buildPlayerPayload();
      const res = await fetch("/api/matchmaking/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "queue",
          categories,
          mode,
          maxPlayers,
          player: payload,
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
      roomEpochRef.current += 1;
      matchPlayerIdRef.current = payload.playerId;
      setMatchPlayerId(payload.playerId);
      resetMatchRefs();
      if (data.matched) sfx.matchFound(profile.soundEnabled);
      roomRef.current = data.room;
      setRoom(data.room);
      setResultSummary(null);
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
      const payload = buildPlayerPayload();
      const res = await fetch("/api/matchmaking/room", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categories,
          mode: "blitz",
          maxPlayers,
          player: payload,
        }),
      });
      const data = (await res.json()) as { room?: MatchRoom; error?: string };
      if (!res.ok || !data.room) {
        setError(data.error || "Failed to create room.");
        return;
      }
      roomEpochRef.current += 1;
      matchPlayerIdRef.current = payload.playerId;
      setMatchPlayerId(payload.playerId);
      resetMatchRefs();
      roomRef.current = data.room;
      setRoom(data.room);
      setResultSummary(null);
      setResetSignal((n) => n + 1);
    } catch {
      setError("Network error creating private room.");
    } finally {
      setBusy(false);
    }
  };

  const handleStartNow = async () => {
    if (!room) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/matchmaking/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", code: room.code }),
      });
      const data = (await res.json()) as { room?: MatchRoom; error?: string };
      if (res.ok && data.room) {
        sfx.matchFound(profile.soundEnabled);
        resetMatchRefs();
        setRoom(data.room);
        setResetSignal((n) => n + 1);
      } else {
        setError(data.error || "Could not start battle.");
      }
    } catch {
      setError("Network error starting battle.");
    } finally {
      setBusy(false);
    }
  };

  const handleBattleAiNow = async (difficulty: BotDifficulty, fillAll = true) => {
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
          fillAll,
        }),
      });
      const data = (await res.json()) as { room?: MatchRoom; error?: string };
      if (res.ok && data.room) {
        sfx.matchFound(profile.soundEnabled);
        resetMatchRefs();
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

  const handleCancelQueue = () => {
    const leavingRoom = roomRef.current;
    const leavingPid = matchPlayerIdRef.current ?? profile.playerId;

    // Immediately invalidate any in-flight polls & return straight to the lobby
    roomEpochRef.current += 1;
    roomRef.current = null;
    matchPlayerIdRef.current = null;
    setMatchPlayerId(null);
    setRoom(null);
    setResultSummary(null);
    setWaitSeconds(0);
    setBusy(false);
    setError("");
    resetMatchRefs();

    // Clear ?room=... query param so browser/WebView refreshes don't auto-rejoin
    if (typeof window !== "undefined" && window.location.search.includes("room=")) {
      const url = new URL(window.location.href);
      url.searchParams.delete("room");
      window.history.replaceState({}, "", url.pathname + url.search);
    }

    // Notify server in background to dequeue / remove leaving player
    if (leavingRoom) {
      void fetch(
        `/api/matchmaking/queue?code=${encodeURIComponent(leavingRoom.code)}&playerId=${encodeURIComponent(leavingPid)}`,
        { method: "DELETE" }
      ).catch(() => {});
    }
  };

  const handleExitMatch = () => {
    const leavingRoom = roomRef.current;
    const leavingPid = matchPlayerIdRef.current ?? profile.playerId;

    // Immediately invalidate polls & return straight to the Arena Lobby (no Defeat popup)
    roomEpochRef.current += 1;
    roomRef.current = null;
    matchPlayerIdRef.current = null;
    setMatchPlayerId(null);
    setRoom(null);
    setResultSummary(null);
    setWaitSeconds(0);
    setBusy(false);
    setError("");
    resetMatchRefs();

    if (typeof window !== "undefined" && window.location.search.includes("room=")) {
      const url = new URL(window.location.href);
      url.searchParams.delete("room");
      window.history.replaceState({}, "", url.pathname + url.search);
    }

    // Best-effort notify server so opponents aren't stuck waiting
    if (leavingRoom) {
      if (leavingRoom.status === "waiting") {
        void fetch(
          `/api/matchmaking/queue?code=${encodeURIComponent(leavingRoom.code)}&playerId=${encodeURIComponent(leavingPid)}`,
          { method: "DELETE" }
        ).catch(() => {});
      } else if (leavingRoom.status === "countdown" || leavingRoom.status === "active") {
        void fetch("/api/matchmaking/state", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: leavingRoom.code,
            playerId: leavingPid,
            forfeited: true,
          }),
        }).catch(() => {});
      }
    }
  };

  const handleForfeit = () => {
    const current = roomRef.current;
    if (!current) return;
    const pid = matchPlayerIdRef.current ?? profile.playerId;

    // Immediately show the Defeat window with zero network wait
    finalizeMatch(current, {
      result: "LOSS",
      reason: "You forfeited the battle",
    });

    // Notify server best-effort so opponent also sees the win
    void fetch("/api/matchmaking/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: current.code,
        playerId: pid,
        forfeited: true,
      }),
    }).catch(() => {});
  };

  const onSnapshot = useCallback((snap: PoseEngineSnapshot) => {
    snapRef.current = snap;
    if (snap.totalReps > prevTotalRepsRef.current) {
      prevTotalRepsRef.current = snap.totalReps;
      const now = Date.now();
      enduranceLastRepRef.current = now;
      setEnduranceLastRepAt(now);
      // Immediately push every newly completed rep to the server for instant rival updates
      if (now - lastPushAtRef.current >= 160) {
        pushStateNowRef.current?.();
      }
    }
    setMySnap(snap);
  }, []);

  // Wait elapsed counter while searching
  const roomCode = room?.code ?? null;
  const roomStatus = room?.status ?? null;

  useEffect(() => {
    if (!roomCode || roomStatus !== "waiting") return;
    const t = setInterval(() => setWaitSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [roomCode, roomStatus]);

  // Smooth local clock tick + countdown SFX + Endurance & Timeout defeat enforcement
  useEffect(() => {
    if (!roomCode || roomStatus === "waiting" || roomStatus === "finished") return;

    const t = setInterval(() => {
      const current = roomRef.current;
      if (!current || current.status === "finished") return;
      const now = Date.now();
      setClockNow(now);

      if (current.status === "countdown" && current.startedAt) {
        const secsLeft = Math.ceil((current.startedAt - now) / 1000);
        if (secsLeft >= 0 && secsLeft <= 3 && secsLeft !== lastCountdownBeepRef.current) {
          lastCountdownBeepRef.current = secsLeft;
          sfx.countdown(profile.soundEnabled, secsLeft === 0);
        }
        if (secsLeft <= 0) {
          enduranceLastRepRef.current = now;
          setEnduranceLastRepAt(now);
          enduranceFailedRef.current = false;
          prevTotalRepsRef.current = 0;
          // Promote locally right at 0 so tracking/points NEVER freeze waiting on a poll
          const promoted: MatchRoom = { ...current, status: "active" };
          roomRef.current = promoted;
          setRoom(promoted);
        }
      }

      // Endurance pace-clock defeat check (syncs to server AND guarantees local Defeat window!)
      if (
        current.status === "active" &&
        current.mode === "endurance" &&
        current.startedAt &&
        !enduranceFailedRef.current
      ) {
        const elapsedSec = (now - current.startedAt) / 1000;
        const allowedSec = Math.max(2.2, 6.5 - Math.floor(elapsedSec / 15) * 0.65);
        if ((now - enduranceLastRepRef.current) / 1000 > allowedSec) {
          enduranceFailedRef.current = true;
          const pid = matchPlayerIdRef.current ?? profile.playerId;

          void (async () => {
            try {
              const res = await fetch("/api/matchmaking/state", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  code: current.code,
                  playerId: pid,
                  failedEndurance: true,
                }),
              });
              const data = (await res.json().catch(() => ({}))) as { room?: MatchRoom };
              if (data.room && data.room.status === "finished") {
                setRoom(data.room);
                finalizeMatch(data.room, {
                  result: "LOSS",
                  reason: "You missed the Endurance pace clock",
                });
                return;
              }
            } catch {
              // fallback below guarantees defeat screen opens even offline
            }
            finalizeMatch(current, {
              result: "LOSS",
              reason: "You missed the Endurance pace clock",
            });
          })();
        }
      }

      // Target-race safety fallback (1.5s after either player reaches targetReps)
      if (
        current.status === "active" &&
        current.mode === "race" &&
        current.targetReps &&
        !raceFallbackRef.current
      ) {
        const pid = matchPlayerIdRef.current ?? profile.playerId;
        const opp = current.players.find((p) => p.playerId !== pid);
        const myRepsNow = snapRef.current?.totalReps ?? 0;
        const oppRepsNow = opp?.totalReps ?? 0;
        const meHit = myRepsNow >= current.targetReps;
        const oppHit = oppRepsNow >= current.targetReps;
        if (meHit || oppHit) {
          if (!raceHitAtRef.current) {
            raceHitAtRef.current = now;
          } else if (now - raceHitAtRef.current >= 1500) {
            raceFallbackRef.current = true;
            const myScoreNow = snapRef.current?.weightedScore ?? 0;
            const oppScoreNow = opp?.score ?? 0;
            let outcome: "WIN" | "LOSS" | "DRAW";
            if (meHit && oppHit && myRepsNow === oppRepsNow && myScoreNow === oppScoreNow) {
              outcome = "DRAW";
            } else if (
              meHit &&
              (!oppHit || myRepsNow > oppRepsNow || (myRepsNow === oppRepsNow && myScoreNow > oppScoreNow))
            ) {
              outcome = "WIN";
            } else {
              outcome = "LOSS";
            }
            finalizeMatch(current, {
              result: outcome,
              reason:
                outcome === "DRAW"
                  ? `Tie match — both hit ${current.targetReps} reps`
                  : outcome === "WIN"
                    ? `Reached ${current.targetReps} reps first`
                    : `Opponent reached ${current.targetReps} reps first`,
            });
          }
        }
      }

      // Timed match safety fallback (1.5s past endsAt if serverless cold-start/404 skipped finish)
      if (
        current.status === "active" &&
        current.endsAt &&
        now >= current.endsAt + 1500 &&
        !timedFallbackRef.current
      ) {
        timedFallbackRef.current = true;
        const pid = matchPlayerIdRef.current ?? profile.playerId;
        const opp = current.players.find((p) => p.playerId !== pid);
        const myScoreVal = snapRef.current?.weightedScore ?? 0;
        const oppScoreVal = opp?.score ?? 0;
        const outcome: "WIN" | "LOSS" | "DRAW" =
          myScoreVal > oppScoreVal
            ? "WIN"
            : myScoreVal < oppScoreVal
              ? "LOSS"
              : "DRAW";
        finalizeMatch(current, {
          result: outcome,
          reason: "Time expired",
        });
      }
    }, 100);

    return () => clearInterval(t);
  }, [roomCode, roomStatus, profile.playerId, profile.soundEnabled, finalizeMatch]);

  // Stable Room Polling & State Push Loop (sequence-guarded + instant rep push)
  useEffect(() => {
    if (!roomCode || roomStatus === "finished") return;

    let cancelled = false;
    const epoch = roomEpochRef.current;
    const intervalMs = roomStatus === "active" ? 450 : 850;

    const runPoll = async (force = false) => {
      const current = roomRef.current;
      if (cancelled || !current || current.status === "finished") return;
      const now = Date.now();
      if (!force && inFlightSinceRef.current > 0 && now - inFlightSinceRef.current < 1800) {
        return;
      }
      const seq = ++reqSeqRef.current;
      inFlightSinceRef.current = now;
      const pid = matchPlayerIdRef.current ?? profile.playerId;

      try {
        if (current.status === "active" && snapRef.current) {
          lastPushAtRef.current = now;
          const s = snapRef.current;
          const res = await fetch("/api/matchmaking/state", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              code: current.code,
              playerId: pid,
              squats: s.squats,
              situps: s.situps,
              pushups: s.pushups,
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
          if (!res.ok) {
            failCountRef.current += 1;
            if (!cancelled && epoch === roomEpochRef.current) {
              setSyncState(res.status === 404 && failCountRef.current >= 3 ? "lost" : "reconnecting");
            }
            return;
          }
          const data = (await res.json()) as { room?: MatchRoom };
          if (
            !cancelled &&
            epoch === roomEpochRef.current &&
            roomRef.current?.code === current.code &&
            data.room &&
            seq >= appliedSeqRef.current
          ) {
            appliedSeqRef.current = seq;
            failCountRef.current = 0;
            setSyncState("live");
            const nextRoom = mergeRoomMonotonic(data.room);
            roomRef.current = nextRoom;
            setRoom(nextRoom);
            if (nextRoom.status === "finished") {
              finalizeMatch(nextRoom);
            }
          }
        } else {
          const res = await fetch(`/api/matchmaking/room?code=${encodeURIComponent(current.code)}`, {
            cache: "no-store",
          });
          if (!res.ok) {
            failCountRef.current += 1;
            if (!cancelled && epoch === roomEpochRef.current) {
              setSyncState(res.status === 404 && failCountRef.current >= 3 ? "lost" : "reconnecting");
            }
            return;
          }
          const data = (await res.json()) as { room?: MatchRoom };
          if (
            !cancelled &&
            epoch === roomEpochRef.current &&
            roomRef.current?.code === current.code &&
            data.room &&
            seq >= appliedSeqRef.current
          ) {
            appliedSeqRef.current = seq;
            failCountRef.current = 0;
            setSyncState("live");
            if (current.status === "waiting" && data.room.status !== "waiting") {
              sfx.matchFound(profile.soundEnabled);
            }
            const nextRoom = mergeRoomMonotonic(data.room);
            roomRef.current = nextRoom;
            setRoom(nextRoom);
            if (nextRoom.status === "finished") {
              finalizeMatch(nextRoom);
            }
          }
        }
      } catch {
        failCountRef.current += 1;
        if (!cancelled && epoch === roomEpochRef.current) {
          setSyncState("reconnecting");
        }
      } finally {
        if (seq === reqSeqRef.current) {
          inFlightSinceRef.current = 0;
        }
      }
    };

    pushStateNowRef.current = () => {
      void runPoll(true);
    };

    void runPoll(true);
    const timer = setInterval(() => void runPoll(false), intervalMs);

    return () => {
      cancelled = true;
      pushStateNowRef.current = null;
      clearInterval(timer);
    };
  }, [roomCode, roomStatus, profile.playerId, profile.soundEnabled, finalizeMatch, mergeRoomMonotonic]);

  // Safety trigger if room transitions to finished via any path
  useEffect(() => {
    if (room && room.status === "finished" && recordedRoomRef.current !== room.code) {
      finalizeMatch(room);
    }
  }, [room, finalizeMatch]);

  const opponents = useMemo(
    () => room?.players.filter((p) => p.playerId !== activePlayerId) ?? [],
    [room, activePlayerId]
  );
  const opponent = useMemo(
    () =>
      [...opponents].sort((a, b) => b.score - a.score || b.totalReps - a.totalReps)[0] ??
      null,
    [opponents]
  );

  const meInRoom = useMemo(
    () => room?.players.find((p) => p.playerId === activePlayerId) ?? null,
    [room, activePlayerId]
  );
  const myScore = Math.max(mySnap?.weightedScore ?? 0, meInRoom?.score ?? 0);
  const myReps = Math.max(mySnap?.totalReps ?? 0, meInRoom?.totalReps ?? 0);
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

  const returnToLobby = () => {
    roomEpochRef.current += 1;
    roomRef.current = null;
    matchPlayerIdRef.current = null;
    setMatchPlayerId(null);
    setRoom(null);
    setResultSummary(null);
    setWaitSeconds(0);
    resetMatchRefs();
  };

  // Lobby or Waiting Queue (only when no results modal is showing)
  if ((!room || room.status === "waiting") && !resultSummary) {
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
          categories={categories}
          mode={mode}
          maxPlayers={maxPlayers}
          onCategoriesChange={setCategories}
          onModeChange={(m) => {
            setMode(m);
            if (m === "private" && maxPlayers < 2) setMaxPlayers(4);
          }}
          onMaxPlayersChange={setMaxPlayers}
          waitingRoom={room}
          currentPlayerId={activePlayerId}
          waitSeconds={waitSeconds}
          busy={busy}
          error={error}
          isSignedIn={Boolean(authUser)}
          squadEnabled={flags.squadMatchmaking}
          onFindMatch={() => void handleFindMatch()}
          onCancelQueue={handleCancelQueue}
          onCreatePrivate={() => void handleCreatePrivate()}
          onJoinPrivate={(code) => void joinRoomByCode(code)}
          onStartNow={() => void handleStartNow()}
          onBattleAiNow={(diff, fillAll) => void handleBattleAiNow(diff, fillAll)}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-3.5 sm:px-6 pt-4 space-y-4">
      {/* Sticky Top Battle Scoreboard HUD */}
      {room && (
        <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] sm:top-16 z-30 rounded-2xl sm:rounded-3xl border border-white/[0.12] bg-[#111114]/95 backdrop-blur-xl p-3 sm:p-4 shadow-2xl">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
            {/* Player side */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#C8FF00] text-[#09090B] font-display font-extrabold text-lg">
                {myReps}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-semibold text-xs sm:text-sm text-white">
                    {profile.name}
                  </span>
                  {(mySnap?.combo ?? 0) >= 3 && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-[#C8FF00]/20 px-1.5 py-0.5 text-[9px] font-mono font-bold text-[#C8FF00]">
                      <Flame className="h-2.5 w-2.5" /> {mySnap?.combo}x
                    </span>
                  )}
                </div>
                <div className="font-display text-2xl sm:text-4xl font-extrabold leading-none text-[#C8FF00] tabular-nums">
                  {myScore.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Center Clock / Target */}
            <div className="text-center px-2 sm:px-6">
              <div className="text-[9px] sm:text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400">
                {CATEGORIES[room.category].shortName} · {MODES[room.mode].shortName}
              </div>
              {remainingSec !== null ? (
                <div
                  className={`mt-0.5 flex items-center justify-center gap-1 font-mono text-2xl sm:text-4xl font-bold tabular-nums leading-none ${
                    remainingSec <= 10 ? "text-[#FF5A36] animate-pulse" : "text-white"
                  }`}
                >
                  <Clock className="h-4 w-4 text-zinc-500 hidden sm:block" />
                  {String(Math.floor(remainingSec / 60)).padStart(2, "0")}:
                  {String(remainingSec % 60).padStart(2, "0")}
                </div>
              ) : room.targetReps ? (
                <div className="mt-0.5 font-mono text-xl sm:text-3xl font-bold text-white tabular-nums leading-none">
                  TO {room.targetReps}
                </div>
              ) : enduranceWindowLeft ? (
                <div
                  className={`mt-0.5 font-mono text-2xl sm:text-3xl font-bold tabular-nums leading-none ${
                    enduranceWindowLeft.left <= 1.8 ? "text-[#FF5A36]" : "text-[#00D8FF]"
                  }`}
                >
                  {enduranceWindowLeft.left.toFixed(1)}s
                </div>
              ) : (
                <div className="mt-0.5 font-display text-2xl sm:text-3xl font-extrabold text-white">
                  {room.status === "countdown" ? `IN ${countdownSec}` : "LIVE"}
                </div>
              )}
            </div>

            {/* Opponent side */}
            <div className="flex items-center justify-end gap-2.5 sm:gap-3 min-w-0 text-right">
              <div className="min-w-0">
                <div className="flex items-center justify-end gap-1.5">
                  <span className="truncate font-semibold text-xs sm:text-sm text-white">
                    {opponent?.name ?? "Rival"}
                  </span>
                </div>
                <div className="font-display text-2xl sm:text-4xl font-extrabold leading-none text-[#FF5A36] tabular-nums">
                  {oppScore.toLocaleString()}
                </div>
              </div>
              <div className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FF5A36] text-white font-display font-extrabold text-lg">
                {opponent?.totalReps ?? 0}
              </div>
            </div>
          </div>

          {/* Tug-of-War Bar + sync indicator + quick mobile forfeit trigger */}
          <div className="mt-3 flex items-center gap-2.5 sm:gap-3">
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-mono uppercase tracking-wider ${
                syncState === "live"
                  ? "border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981]"
                  : syncState === "reconnecting"
                    ? "border-[#FACC15]/40 bg-[#FACC15]/10 text-[#FACC15]"
                    : "border-[#FF5A36]/45 bg-[#FF5A36]/15 text-[#FF5A36]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  syncState === "live"
                    ? "bg-[#10B981] animate-pulse"
                    : syncState === "reconnecting"
                      ? "bg-[#FACC15] animate-pulse"
                      : "bg-[#FF5A36]"
                }`}
              />
              {syncState === "live"
                ? "Live"
                : syncState === "reconnecting"
                  ? "Sync..."
                  : "Lost"}
            </span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#FF5A36]/60 flex">
              <div
                className="h-full bg-[#C8FF00] transition-all duration-300"
                style={{ width: `${myTugPct}%` }}
              />
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {room.status !== "finished" && (
                <button
                  type="button"
                  onClick={handleForfeit}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-[#09090B] px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-400 hover:border-[#FF5A36]/50 hover:text-[#FF5A36] transition"
                >
                  <Flag className="h-3 w-3" />
                  Forfeit
                </button>
              )}
              <button
                type="button"
                onClick={handleExitMatch}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-200 hover:border-white/30 hover:text-white transition"
              >
                <LogOut className="h-3 w-3" />
                Exit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Countdown Banner */}
      {room && room.status === "countdown" && (
        <div className="rounded-3xl border border-[#C8FF00]/40 bg-[#C8FF00]/10 py-6 px-4 text-center">
          <div className="font-mono text-xs uppercase tracking-[0.22em] text-[#C8FF00]">
            {opponents.length > 1
              ? `Squad Locked · ${room.players.length} Athletes Ready`
              : `Match Found · ${opponent?.name ?? "Rival"} Locked In`}
          </div>
          {room.selectedFromPool && (
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#00D8FF]/40 bg-[#00D8FF]/15 px-3 py-1 font-mono text-[11px] font-bold uppercase text-[#00D8FF]">
              Chosen From Pool: {CATEGORIES[room.category].shortName}
            </div>
          )}
          <div className="font-display text-7xl sm:text-8xl font-extrabold text-white leading-none mt-1 tabular-nums">
            {countdownSec > 0 ? countdownSec : "CLASH!"}
          </div>
          <p className="mt-2 text-xs text-zinc-300">
            {CATEGORIES[room.category].setupTip}
          </p>
        </div>
      )}

      {/* Main Split Battle Stage */}
      {room && (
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
              liveScore={myScore}
              opponentScore={oppScore}
              onSourceChange={setSource}
              onSnapshot={onSnapshot}
            />

            {/* Player Personal Rep & Live Points Strip */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2.5">
              <div className="rounded-2xl border border-[#C8FF00]/30 bg-[#C8FF00]/[0.08] px-2 py-2.5 text-center">
                <div className="font-display text-xl sm:text-2xl font-extrabold text-[#C8FF00] tabular-nums leading-none">
                  {myScore.toLocaleString()}
                </div>
                <div className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-[#C8FF00]/80 mt-1">
                  Points
                </div>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-[#111114] px-2 py-2.5 text-center">
                <div className="font-display text-xl sm:text-2xl font-extrabold text-white tabular-nums leading-none">
                  {mySnap?.squats ?? 0}
                </div>
                <div className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-zinc-500 mt-1">
                  Squats
                </div>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-[#111114] px-2 py-2.5 text-center">
                <div className="font-display text-xl sm:text-2xl font-extrabold text-white tabular-nums leading-none">
                  {mySnap?.situps ?? 0}
                </div>
                <div className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-zinc-500 mt-1">
                  Sit-Ups
                </div>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-[#111114] px-2 py-2.5 text-center">
                <div className="font-display text-xl sm:text-2xl font-extrabold text-white tabular-nums leading-none">
                  {mySnap?.pushups ?? 0}
                </div>
                <div className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-zinc-500 mt-1">
                  Push-Ups
                </div>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-[#111114] px-2 py-2.5 text-center">
                <div className="font-display text-xl sm:text-2xl font-extrabold text-[#00D8FF] tabular-nums leading-none">
                  {mySnap?.avgFormPct ?? 100}%
                </div>
                <div className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-zinc-500 mt-1">
                  Form
                </div>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-[#111114] px-2 py-2.5 text-center">
                <div className="font-display text-xl sm:text-2xl font-extrabold text-[#FACC15] tabular-nums leading-none">
                  {mySnap?.rpm ?? 0}
                </div>
                <div className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-zinc-500 mt-1">
                  RPM
                </div>
              </div>
            </div>
          </div>

          {/* Right rail: Opponent live skeleton mirror + controls */}
          <div className="space-y-3">
            <OpponentArena
              opponents={opponents}
              myName={profile.name}
              myScore={myScore}
              myReps={myReps}
              targetReps={room.targetReps}
            />

            {room.category === "hybrid" && (
              <div className="rounded-2xl border border-[#00D8FF]/30 bg-[#00D8FF]/10 px-4 py-3 flex items-center justify-between">
                <div className="text-xs text-zinc-200 font-medium flex items-center gap-2">
                  <Zap className="h-4 w-4 text-[#00D8FF]" />
                  Next Switch (
                  {mySnap?.targetExercise === "squat"
                    ? "Squats"
                    : mySnap?.targetExercise === "situp"
                      ? "Sit-Ups"
                      : "Push-Ups"}
                  )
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
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleForfeit}
                  className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-[#FF5A36] transition"
                >
                  <Flag className="h-3.5 w-3.5" />
                  Forfeit
                </button>
                <button
                  type="button"
                  onClick={handleExitMatch}
                  className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-white/30 hover:text-white transition"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Exit Match
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Results Modal (always rendered whenever resultSummary is set!) */}
      {resultSummary && (
        <MatchResultsModal
          result={resultSummary.result}
          reason={resultSummary.reason}
          category={resultSummary.category}
          mode={resultSummary.mode}
          opponentName={resultSummary.opponentName}
          opponentScore={resultSummary.opponentScore}
          myScore={resultSummary.myScore}
          squats={resultSummary.squats}
          situps={resultSummary.situps}
          pushups={resultSummary.pushups}
          perfectReps={resultSummary.perfectReps}
          avgFormPct={resultSummary.avgFormPct}
          bestCombo={resultSummary.bestCombo}
          coinsEarned={resultSummary.coinsEarned}
          xpEarned={resultSummary.xpEarned}
          eloDelta={resultSummary.eloDelta}
          rankTier={resultSummary.rankTier}
          rankMultiplier={resultSummary.rankMultiplier}
          rankedUp={resultSummary.rankedUp}
          leveledUp={resultSummary.leveledUp}
          newLevel={resultSummary.newLevel}
          unlockedBadges={resultSummary.unlockedBadges}
          standings={resultSummary.standings}
          onRematch={() => {
            returnToLobby();
            void handleFindMatch();
          }}
          onNewLobby={returnToLobby}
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
