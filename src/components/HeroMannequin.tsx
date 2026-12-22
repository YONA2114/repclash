"use client";

import { useEffect, useRef, useState } from "react";
import { drawCompactSkeleton } from "@/lib/pose/drawSkeleton";
import { angleBetween, LM, quantizeCompactPose, synthesizePose } from "@/lib/pose/math";
import type { ExerciseKind } from "@/types/game";

export function HeroMannequin() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [exercise, setExercise] = useState<ExerciseKind>("squat");
  const [hud, setHud] = useState({ reps: 12, angle: 174, depth: 0, phase: "READY" });
  const exerciseRef = useRef<ExerciseKind>("squat");

  useEffect(() => {
    exerciseRef.current = exercise;
  }, [exercise]);

  useEffect(() => {
    let rafId = 0;
    let repCounter = 12;
    let prevPhase = 0;
    const start = performance.now();

    const loop = (now: number) => {
      const ex = exerciseRef.current;
      const elapsed = (now - start) / 1000;
      const period = ex === "squat" ? 2.1 : ex === "situp" ? 2.35 : 1.95;
      const cycle = (elapsed % period) / period;
      const depth = Math.pow(Math.sin(cycle * Math.PI), 1.3);

      if (cycle < prevPhase) {
        repCounter += 1;
      }
      prevPhase = cycle;

      const pts = synthesizePose(ex, depth);
      const packet = quantizeCompactPose(pts);
      const angle =
        ex === "squat"
          ? angleBetween(pts[LM.LEFT_HIP], pts[LM.LEFT_KNEE], pts[LM.LEFT_ANKLE])
          : ex === "situp"
            ? angleBetween(pts[LM.LEFT_SHOULDER], pts[LM.LEFT_HIP], pts[LM.LEFT_KNEE])
            : angleBetween(pts[LM.LEFT_SHOULDER], pts[LM.LEFT_ELBOW], pts[LM.LEFT_WRIST]);

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          drawCompactSkeleton(
            ctx,
            canvas.width,
            canvas.height,
            packet,
            ex === "squat" ? "#C8FF00" : ex === "situp" ? "#FF5A36" : "#10B981",
            { pulse: depth > 0.85, backgroundGrid: true }
          );
        }
      }

      if (Math.floor(now / 70) !== Math.floor((now - 16) / 70)) {
        setHud({
          reps: repCounter,
          angle: Math.round(angle),
          depth: Math.round(depth * 100),
          phase: depth > 0.82 ? "PERFECT" : depth > 0.25 ? "ACTIVE" : "LOCK",
        });
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const accent =
    exercise === "squat"
      ? "#C8FF00"
      : exercise === "situp"
        ? "#FF5A36"
        : "#10B981";

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/[0.1] bg-[#111114]/90 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
      {/* Top telemetry bar */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full animate-pulse" style={{ backgroundColor: accent }} />
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-300">
            Pose Engine Preview
          </span>
        </div>
        <div className="flex rounded-full border border-white/[0.08] bg-[#09090B] p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setExercise("squat")}
            className={`rounded-full px-3 py-1 transition ${
              exercise === "squat"
                ? "bg-[#C8FF00] text-[#09090B]"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Squats
          </button>
          <button
            type="button"
            onClick={() => setExercise("situp")}
            className={`rounded-full px-3 py-1 transition ${
              exercise === "situp"
                ? "bg-[#FF5A36] text-white"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Sit-Ups
          </button>
          <button
            type="button"
            onClick={() => setExercise("pushup")}
            className={`rounded-full px-3 py-1 transition ${
              exercise === "pushup"
                ? "bg-[#10B981] text-[#09090B]"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Push-Ups
          </button>
        </div>
      </div>

      {/* Live Canvas Stage */}
      <div className="relative aspect-[4/3.6] w-full overflow-hidden rounded-2xl border border-white/[0.06] bg-[#09090B]">
        <canvas
          ref={canvasRef}
          width={480}
          height={432}
          className="h-full w-full block"
        />

        {/* Depth bar */}
        <div className="absolute right-3.5 top-4 bottom-4 w-2 rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className="absolute bottom-0 inset-x-0 rounded-full transition-[height] duration-75"
            style={{
              height: `${hud.depth}%`,
              backgroundColor: hud.depth >= 80 ? "#00D8FF" : accent,
            }}
          />
        </div>

        {/* Rep counter badge */}
        <div className="absolute left-3.5 top-3.5 rounded-xl border border-white/[0.08] bg-[#09090B]/85 px-3 py-2 backdrop-blur-md">
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
            Reps
          </div>
          <div className="font-display text-4xl font-extrabold leading-none text-white tabular-nums">
            {hud.reps}
          </div>
        </div>

        {/* Live joint angle chip */}
        <div className="absolute left-3.5 bottom-3.5 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#09090B]/85 px-3 py-1.5 backdrop-blur-md">
          <span className="font-mono text-xs font-bold tabular-nums" style={{ color: accent }}>
            {hud.angle}°
          </span>
          <span className="h-3 w-px bg-white/15" />
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-300">
            {hud.phase}
          </span>
        </div>
      </div>

      {/* Mini live battle strip */}
      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-[#09090B] px-4 py-3">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
            On-Device Privacy
          </div>
          <div className="text-xs font-medium text-zinc-200">
            Zero video uploaded · Skeleton only
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
            Latency
          </div>
          <div className="font-mono text-xs font-bold text-[#00D8FF]">
            ~30 FPS Local AI
          </div>
        </div>
      </div>
    </div>
  );
}
