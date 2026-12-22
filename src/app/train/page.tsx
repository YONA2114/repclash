"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  Clock,
  Coins,
  RotateCcw,
  Swords,
  Zap,
} from "lucide-react";
import { CATEGORIES, CATEGORY_LIST } from "@/lib/catalog";
import { usePlayer } from "@/components/PlayerProvider";
import { PoseViewport } from "@/components/PoseViewport";
import type {
  CategoryId,
  PoseEngineSnapshot,
  SensitivityLevel,
  TrackingSource,
} from "@/types/game";

export default function TrainPage() {
  const { profile, activeTheme, recordTrainingSession, pushToast, updateProfileBasics } =
    usePlayer();
  const [category, setCategory] = useState<CategoryId>("squats");
  const [goal, setGoal] = useState<number>(20);
  const [sessionActive, setSessionActive] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);
  const [source, setSource] = useState<TrackingSource>("camera");
  const [snap, setSnap] = useState<PoseEngineSnapshot | null>(null);
  const [bankedResult, setBankedResult] = useState<{
    squats: number;
    situps: number;
    pushups: number;
    coins: number;
    xp: number;
  } | null>(null);

  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    if (!sessionActive) return;
    if (!startedAtRef.current) startedAtRef.current = Date.now();
    const t = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 1000);
    return () => clearInterval(t);
  }, [sessionActive]);

  const handleSnapshot = useCallback((next: PoseEngineSnapshot) => {
    setSnap(next);
  }, []);

  const bankSession = () => {
    const squats = snap?.squats ?? 0;
    const situps = snap?.situps ?? 0;
    const pushups = snap?.pushups ?? 0;
    if (squats + situps + pushups <= 0) {
      pushToast({
        title: "No reps logged yet",
        subtitle: "Complete a squat, sit-up, or push-up before saving.",
        tone: "coral",
      });
      return;
    }
    const rewards = recordTrainingSession({
      squats,
      situps,
      pushups,
      perfectReps: snap?.perfectReps ?? 0,
      bestCombo: snap?.bestCombo ?? 0,
      source,
      durationSec: Math.max(10, elapsedSec),
    });
    setBankedResult({ squats, situps, pushups, ...rewards });
    pushToast({
      title: "Session Saved!",
      subtitle: `+${rewards.coins} RC · +${rewards.xp} XP`,
      tone: "volt",
    });
    setSessionActive(false);
  };

  const restartSession = () => {
    setBankedResult(null);
    setResetSignal((n) => n + 1);
    startedAtRef.current = Date.now();
    setElapsedSec(0);
    setSessionActive(true);
  };

  const totalReps = snap?.totalReps ?? 0;
  const goalPct = Math.min(100, Math.round((totalReps / Math.max(1, goal)) * 100));
  const catMeta = CATEGORIES[category];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] text-[#00D8FF]">
            <Activity className="h-3.5 w-3.5" /> Solo AI Form Lab
          </div>
          <h1 className="mt-1 font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide text-white">
            Train & Calibrate
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {CATEGORY_LIST.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategory(cat.id);
                restartSession();
              }}
              className={`rounded-full border px-4 py-1.5 text-xs font-bold uppercase tracking-wider transition ${
                category === cat.id
                  ? "bg-[#C8FF00] border-[#C8FF00] text-[#09090B]"
                  : "border-white/10 bg-[#111114] text-zinc-400 hover:text-white"
              }`}
            >
              {cat.shortName}
            </button>
          ))}
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid gap-5 lg:grid-cols-[1.8fr_1fr] items-start">
        <PoseViewport
          category={category}
          sensitivity={profile.sensitivity}
          theme={activeTheme}
          soundEnabled={profile.soundEnabled}
          active={sessionActive}
          resetSignal={resetSignal}
          initialSource={source}
          onSourceChange={setSource}
          onSnapshot={handleSnapshot}
        />

        {/* Right Telemetry Panel */}
        <div className="space-y-4">
          <div className="rounded-3xl border border-white/[0.1] bg-[#111114] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                Session Total
              </span>
              <span className="flex items-center gap-1.5 font-mono text-xs text-zinc-300 tabular-nums">
                <Clock className="h-3.5 w-3.5 text-[#00D8FF]" />
                {String(Math.floor(elapsedSec / 60)).padStart(2, "0")}:
                {String(elapsedSec % 60).padStart(2, "0")}
              </span>
            </div>

            <div className="flex items-baseline gap-3">
              <span
                className="font-display text-7xl font-extrabold leading-none tabular-nums"
                style={{ color: catMeta.accent }}
              >
                {totalReps}
              </span>
              <span className="font-mono text-sm uppercase tracking-wider text-zinc-400">
                / {goal} goal
              </span>
            </div>

            <div className="h-2.5 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${goalPct}%`,
                  backgroundColor: goalPct >= 100 ? "#C8FF00" : catMeta.accent,
                }}
              />
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-center pt-1">
              <div className="rounded-xl border border-white/[0.06] bg-[#09090B] py-2.5">
                <div className="font-mono text-base font-bold text-white tabular-nums">
                  {snap?.squats ?? 0}
                </div>
                <div className="text-[9px] uppercase tracking-wider text-zinc-500">Squats</div>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-[#09090B] py-2.5">
                <div className="font-mono text-base font-bold text-white tabular-nums">
                  {snap?.situps ?? 0}
                </div>
                <div className="text-[9px] uppercase tracking-wider text-zinc-500">Sit-Ups</div>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-[#09090B] py-2.5">
                <div className="font-mono text-base font-bold text-white tabular-nums">
                  {snap?.pushups ?? 0}
                </div>
                <div className="text-[9px] uppercase tracking-wider text-zinc-500">Push-Ups</div>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-[#09090B] py-2.5">
                <div className="font-mono text-base font-bold text-[#00D8FF] tabular-nums">
                  {snap?.avgFormPct ?? 100}%
                </div>
                <div className="text-[9px] uppercase tracking-wider text-zinc-500">Form</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl border border-white/[0.06] bg-[#09090B] py-2">
                <span className="font-mono text-sm font-bold text-[#C8FF00] tabular-nums">
                  {snap?.perfectReps ?? 0}
                </span>
                <span className="text-[10px] uppercase text-zinc-500 ml-1.5">Perfect</span>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-[#09090B] py-2">
                <span className="font-mono text-sm font-bold text-[#FACC15] tabular-nums">
                  {snap?.bestCombo ?? 0}x
                </span>
                <span className="text-[10px] uppercase text-zinc-500 ml-1.5">Best Combo</span>
              </div>
            </div>

            {bankedResult ? (
              <div className="rounded-2xl border border-[#C8FF00]/40 bg-[#C8FF00]/10 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#C8FF00]">
                  <CheckCircle2 className="h-4 w-4" />
                  Progress Banked To Profile
                </div>
                <div className="flex items-center gap-4 text-xs font-mono">
                  <span className="text-[#FACC15] flex items-center gap-1">
                    <Coins className="h-3.5 w-3.5" /> +{bankedResult.coins} RC
                  </span>
                  <span className="text-white flex items-center gap-1">
                    <Zap className="h-3.5 w-3.5 text-[#C8FF00]" /> +{bankedResult.xp} XP
                  </span>
                </div>
                <button
                  type="button"
                  onClick={restartSession}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#C8FF00] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#09090B]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Start New Set
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={bankSession}
                  className="rounded-2xl bg-[#C8FF00] px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] transition"
                >
                  Save & Claim XP
                </button>
                <button
                  type="button"
                  onClick={restartSession}
                  className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/[0.08] transition"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              </div>
            )}
          </div>

          {/* Calibration & Target Controls */}
          <div className="rounded-3xl border border-white/[0.08] bg-[#111114] p-5 space-y-4">
            <div>
              <label className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Rep Target Goal
              </label>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {[10, 20, 30, 50].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGoal(g)}
                    className={`rounded-xl border py-2 font-mono text-xs font-bold transition ${
                      goal === g
                        ? "border-[#00D8FF] bg-[#00D8FF]/15 text-[#00D8FF]"
                        : "border-white/[0.08] bg-[#09090B] text-zinc-400 hover:text-white"
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Tracking Sensitivity
              </label>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(["strict", "standard", "accessible"] as SensitivityLevel[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => updateProfileBasics({ sensitivity: s })}
                    className={`rounded-xl border py-2 text-xs font-semibold capitalize transition ${
                      profile.sensitivity === s
                        ? "border-[#C8FF00] bg-[#C8FF00]/10 text-[#C8FF00]"
                        : "border-white/[0.08] bg-[#09090B] text-zinc-400 hover:text-white"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.06] bg-[#09090B] p-3 text-xs text-zinc-400">
              <strong className="text-zinc-200">Framing Tip:</strong>{" "}
              {catMeta.setupTip}
            </div>

            <Link
              href={`/arena?cat=${category}`}
              className="flex items-center justify-center gap-2 rounded-xl border border-[#FF5A36]/40 bg-[#FF5A36]/10 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#FF5A36] hover:bg-[#FF5A36]/20 transition"
            >
              <Swords className="h-3.5 w-3.5" />
              Ready? Enter Live Battle
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
