"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Cpu,
  FlipHorizontal,
  Play,
  RefreshCw,
  Square,
  SwitchCamera,
  Zap,
} from "lucide-react";
import { CATEGORIES } from "@/lib/catalog";
import { drawPlayerSkeleton } from "@/lib/pose/drawSkeleton";
import { getPoseLandmarker } from "@/lib/pose/landmarker";
import { synthesizePose } from "@/lib/pose/math";
import { RepEngine } from "@/lib/pose/repEngine";
import { sfx } from "@/lib/sound";
import type {
  CategoryId,
  ExerciseKind,
  PoseEngineSnapshot,
  SensitivityLevel,
  SkeletonTheme,
  TrackingSource,
} from "@/types/game";

interface PoseViewportProps {
  category: CategoryId;
  sensitivity: SensitivityLevel;
  theme: SkeletonTheme;
  soundEnabled: boolean;
  active: boolean;
  resetSignal?: number;
  initialSource?: TrackingSource;
  liveScore?: number;
  opponentScore?: number;
  onSourceChange?: (source: TrackingSource) => void;
  onSnapshot: (snap: PoseEngineSnapshot) => void;
}

export function PoseViewport({
  category,
  sensitivity,
  theme,
  soundEnabled,
  active,
  resetSignal = 0,
  initialSource = "camera",
  liveScore,
  opponentScore,
  onSourceChange,
  onSnapshot,
}: PoseViewportProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const engineRef = useRef<RepEngine>(new RepEngine(category, sensitivity));

  const [source, setSource] = useState<TrackingSource>(initialSource);
  const [camStatus, setCamStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [camError, setCamError] = useState<string>("");
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [mirror, setMirror] = useState(true);
  const [autoDemo, setAutoDemo] = useState(false);
  const [demoHold, setDemoHold] = useState(false);
  const [freeformDemoEx, setFreeformDemoEx] = useState<ExerciseKind>(
    category === "situps" ? "situp" : category === "pushups" ? "pushup" : "squat"
  );
  const [hud, setHud] = useState<PoseEngineSnapshot>(() =>
    new RepEngine(category, sensitivity).process(null, 0, false)
  );
  const [repPopup, setRepPopup] = useState<{
    id: number;
    label: string;
    sub: string;
    tone: "volt" | "cyan" | "coral";
  } | null>(null);

  const activeRef = useRef(active);
  const soundRef = useRef(soundEnabled);
  const themeRef = useRef(theme);
  const mirrorRef = useRef(mirror);
  const autoDemoRef = useRef(autoDemo);
  const demoHoldRef = useRef(demoHold);
  const freeformExRef = useRef(freeformDemoEx);
  const onSnapshotRef = useRef(onSnapshot);
  const prevRepTimeRef = useRef(0);
  const prevHybridTargetRef = useRef<ExerciseKind>("squat");
  const demoDepthRef = useRef(0);
  const demoAutoPhaseRef = useRef(0);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);
  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);
  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);
  useEffect(() => {
    mirrorRef.current = mirror;
  }, [mirror]);
  useEffect(() => {
    autoDemoRef.current = autoDemo;
  }, [autoDemo]);
  useEffect(() => {
    demoHoldRef.current = demoHold;
  }, [demoHold]);
  useEffect(() => {
    freeformExRef.current = freeformDemoEx;
  }, [freeformDemoEx]);
  useEffect(() => {
    onSnapshotRef.current = onSnapshot;
  }, [onSnapshot]);

  useEffect(() => {
    engineRef.current.setConfig(category, sensitivity);
  }, [category, sensitivity]);

  useEffect(() => {
    if (resetSignal > 0) {
      engineRef.current.reset();
      prevRepTimeRef.current = 0;
      prevHybridTargetRef.current =
        category === "situps" ? "situp" : category === "pushups" ? "pushup" : "squat";
      const fresh = engineRef.current.process(null, performance.now(), false);
      setHud(fresh);
      onSnapshotRef.current(fresh);
    }
  }, [resetSignal, category]);

  const changeSource = useCallback(
    (next: TrackingSource) => {
      setSource(next);
      setAutoDemo(false);
      setDemoHold(false);
      onSourceChange?.(next);
    },
    [onSourceChange]
  );

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async (requestedFacing: "user" | "environment" = facingMode) => {
    setCamStatus("loading");
    setCamError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera API not supported in this browser.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: requestedFacing,
          width: { ideal: 960 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      await getPoseLandmarker();
      setCamStatus("ready");
    } catch (err) {
      stopCamera();
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to access camera or load pose model.";
      setCamError(msg);
      setCamStatus("error");
    }
  }, [stopCamera, facingMode]);

  const flipFacingMode = useCallback(() => {
    const next = facingMode === "user" ? "environment" : "user";
    stopCamera();
    setFacingMode(next);
    setMirror(next === "user");
  }, [facingMode, stopCamera]);

  // Camera lifecycle
  useEffect(() => {
    if (source === "camera") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void startCamera(facingMode);
    } else {
      stopCamera();
      setCamStatus("idle");
    }
    return () => {
      stopCamera();
    };
  }, [source, facingMode, startCamera, stopCamera]);

  // Keep mobile screen awake while active
  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !("wakeLock" in navigator)) {
      return;
    }
    let sentinel: { release: () => Promise<void> } | null = null;
    const wl = navigator as unknown as {
      wakeLock: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
    };
    wl.wakeLock
      .request("screen")
      .then((s) => {
        sentinel = s;
      })
      .catch(() => {});
    return () => {
      if (sentinel) void sentinel.release().catch(() => {});
    };
  }, [active]);

  // Keyboard bindings for Demo Simulator (Space or ArrowDown)
  useEffect(() => {
    if (source !== "demo") return;
    const onDown = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowDown") {
        e.preventDefault();
        setDemoHold(true);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowDown") {
        e.preventDefault();
        setDemoHold(false);
      }
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, [source]);

  const handleSnapshot = useCallback((snap: PoseEngineSnapshot) => {
    if (
      snap.lastRep &&
      snap.lastRep.timestamp !== prevRepTimeRef.current
    ) {
      prevRepTimeRef.current = snap.lastRep.timestamp;
      if (snap.lastRep.quality !== "SHALLOW") {
        sfx.rep(
          soundRef.current,
          snap.lastRep.quality === "PERFECT",
          snap.lastRep.combo
        );
        setRepPopup({
          id: snap.lastRep.timestamp,
          label:
            snap.lastRep.quality === "PERFECT"
              ? `PERFECT +${snap.lastRep.score}`
              : `+${snap.lastRep.score}`,
          sub:
            snap.lastRep.combo >= 3
              ? `${snap.lastRep.combo}x COMBO`
              : snap.lastRep.exercise === "squat"
                ? "SQUAT LOCKED"
                : snap.lastRep.exercise === "situp"
                  ? "SIT-UP LOCKED"
                  : "PUSH-UP LOCKED",
          tone: snap.lastRep.quality === "PERFECT" ? "cyan" : "volt",
        });
      } else {
        setRepPopup({
          id: snap.lastRep.timestamp,
          label: "SHALLOW",
          sub: "GO DEEPER",
          tone: "coral",
        });
      }
    }

    if (
      category === "hybrid" &&
      snap.targetExercise !== prevHybridTargetRef.current
    ) {
      prevHybridTargetRef.current = snap.targetExercise;
      sfx.switchCue(soundRef.current);
    }

    setHud(snap);
    onSnapshotRef.current(snap);
  }, [category]);

  // Main inference + render loop
  useEffect(() => {
    let rafId = 0;
    let lastUiUpdate = 0;
    let lastVideoTime = -1;
    let lastFrameMs = performance.now();
    let cancelled = false;

    const tick = async (now: number) => {
      if (cancelled) return;
      const dt = Math.min(0.08, Math.max(0.004, (now - lastFrameMs) / 1000));
      lastFrameMs = now;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");

      if (source === "demo") {
        // Drive synthetic athlete motion via hold or auto-pace
        if (autoDemoRef.current && activeRef.current) {
          demoAutoPhaseRef.current = (demoAutoPhaseRef.current + dt / 1.85) % 1;
          demoDepthRef.current = Math.pow(
            Math.sin(demoAutoPhaseRef.current * Math.PI),
            1.25
          );
        } else {
          const target = demoHoldRef.current ? 1 : 0;
          const speed = demoHoldRef.current ? 2.6 : 2.9;
          demoDepthRef.current +=
            Math.sign(target - demoDepthRef.current) *
            Math.min(Math.abs(target - demoDepthRef.current), dt * speed);
        }

        const expectedEx: ExerciseKind =
          category === "squats"
            ? "squat"
            : category === "situps"
              ? "situp"
              : category === "pushups"
                ? "pushup"
                : category === "hybrid"
                  ? prevHybridTargetRef.current
                  : freeformExRef.current;

        const pts = synthesizePose(expectedEx, demoDepthRef.current);
        const snap = engineRef.current.process(pts, now, activeRef.current);

        if (canvas && ctx) {
          // Subtle grid backdrop inside demo canvas
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = "#09090B";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.strokeStyle = "rgba(255,255,255,0.04)";
          ctx.lineWidth = 1;
          for (let x = 40; x < canvas.width; x += 40) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, canvas.height);
            ctx.stroke();
          }
          for (let y = 40; y < canvas.height; y += 40) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
          }
          drawPlayerSkeleton(ctx, canvas.width, canvas.height, pts, themeRef.current, {
            mirror: false,
            exercise: snap.exercise,
            angleDeg: snap.angleDeg,
            depthPct: snap.depthPct,
            isRepFlash: snap.phase === "REP",
          });
        }

        if (
          now - lastUiUpdate > 65 ||
          (snap.lastRep && snap.lastRep.timestamp !== prevRepTimeRef.current)
        ) {
          lastUiUpdate = now;
          handleSnapshot(snap);
        }
      } else if (source === "camera" && camStatus === "ready") {
        const video = videoRef.current;
        if (video && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          try {
            const landmarker = await getPoseLandmarker();
            const result = landmarker.detectForVideo(video, now);
            const landmarks = result.landmarks?.[0] ?? null;
            const snap = engineRef.current.process(landmarks, now, activeRef.current);

            if (canvas && ctx) {
              if (
                canvas.width !== video.videoWidth ||
                canvas.height !== video.videoHeight
              ) {
                canvas.width = video.videoWidth || 640;
                canvas.height = video.videoHeight || 480;
              }
              if (landmarks) {
                drawPlayerSkeleton(
                  ctx,
                  canvas.width,
                  canvas.height,
                  landmarks,
                  themeRef.current,
                  {
                    mirror: mirrorRef.current,
                    exercise: snap.exercise,
                    angleDeg: snap.angleDeg,
                    depthPct: snap.depthPct,
                    isRepFlash: snap.phase === "REP",
                  }
                );
              } else {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
              }
            }

            if (
              now - lastUiUpdate > 65 ||
              (snap.lastRep && snap.lastRep.timestamp !== prevRepTimeRef.current)
            ) {
              lastUiUpdate = now;
              handleSnapshot(snap);
            }
          } catch {
            // keep loop alive across transient frame errors
          }
        }
      }

      if (!cancelled) {
        rafId = requestAnimationFrame((t) => void tick(t));
      }
    };

    rafId = requestAnimationFrame((t) => void tick(t));
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [source, camStatus, category, handleSnapshot]);

  const catMeta = CATEGORIES[category];

  return (
    <div className="flex flex-col gap-3">
      {/* Main Viewport Stage */}
      <div className="relative aspect-[3/4] sm:aspect-[16/10] w-full overflow-hidden rounded-3xl border border-white/[0.1] bg-[#09090B] shadow-2xl">
        {/* Video element */}
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
            source === "camera" && camStatus === "ready" ? "opacity-100" : "opacity-0"
          } ${mirror ? "-scale-x-100" : ""}`}
        />

        {/* Skeleton overlay canvas */}
        <canvas
          ref={canvasRef}
          width={960}
          height={600}
          className="absolute inset-0 h-full w-full object-cover pointer-events-none"
        />

        {/* Subtle corner reticles */}
        <div className="pointer-events-none absolute inset-4">
          <div className="absolute left-0 top-0 h-6 w-6 border-l-2 border-t-2 border-white/25 rounded-tl-md" />
          <div className="absolute right-0 top-0 h-6 w-6 border-r-2 border-t-2 border-white/25 rounded-tr-md" />
          <div className="absolute left-0 bottom-0 h-6 w-6 border-l-2 border-b-2 border-white/25 rounded-bl-md" />
          <div className="absolute right-0 bottom-0 h-6 w-6 border-r-2 border-b-2 border-white/25 rounded-br-md" />
        </div>

        {/* Camera Loading Overlay */}
        {source === "camera" && camStatus === "loading" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#09090B]/92 p-6 text-center backdrop-blur-sm">
            <RefreshCw className="h-9 w-9 animate-spin text-[#C8FF00] mb-3" />
            <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
              Initializing AI Pose Tracker
            </h3>
            <p className="mt-1 text-sm text-zinc-400 max-w-sm">
              Allow camera access and wait a moment while MediaPipe Pose loads locally in your browser.
            </p>
          </div>
        )}

        {/* Camera Error Overlay */}
        {source === "camera" && camStatus === "error" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#09090B]/95 p-6 text-center">
            <CameraOff className="h-10 w-10 text-[#FF5A36] mb-3" />
            <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
              Camera Unavailable
            </h3>
            <p className="mt-1.5 text-sm text-zinc-400 max-w-md">
              {camError || "No webcam detected or camera permission was blocked."}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void startCamera()}
                className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/[0.12] transition"
              >
                <RefreshCw className="h-4 w-4" />
                Retry Camera
              </button>
              <button
                type="button"
                onClick={() => changeSource("demo")}
                className="flex items-center gap-2 rounded-xl bg-[#C8FF00] px-5 py-2.5 text-sm font-bold text-[#09090B] hover:bg-[#d6ff3d] transition"
              >
                <Cpu className="h-4 w-4" />
                Launch Motion Simulator
              </button>
            </div>
          </div>
        )}

        {/* Top HUD Strip */}
        <div className="absolute left-3 right-3 top-3 flex items-start justify-between gap-2 pointer-events-none">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-mono uppercase tracking-wider backdrop-blur-md ${
                source === "camera" && camStatus === "ready"
                  ? "border-[#00D8FF]/40 bg-[#09090B]/80 text-[#00D8FF]"
                  : "border-[#FACC15]/40 bg-[#09090B]/80 text-[#FACC15]"
              }`}
            >
              {source === "camera" ? (
                <>
                  <Camera className="h-3.5 w-3.5" />
                  Verified Cam
                </>
              ) : (
                <>
                  <Cpu className="h-3.5 w-3.5" />
                  Demo Sim
                </>
              )}
            </div>

            <div
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-mono uppercase tracking-wider backdrop-blur-md ${
                hud.bodyVisible
                  ? "border-[#C8FF00]/40 bg-[#09090B]/80 text-[#C8FF00]"
                  : "border-[#FF5A36]/40 bg-[#09090B]/80 text-[#FF5A36]"
              }`}
            >
              {hud.bodyVisible && <CheckCircle2 className="h-3.5 w-3.5" />}
              {hud.bodyVisible ? "Body Locked" : hud.framingMessage}
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            {source === "camera" && (
              <>
                <button
                  type="button"
                  onClick={flipFacingMode}
                  title="Switch front/rear camera"
                  aria-label="Switch front or rear camera"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#09090B]/80 text-zinc-200 hover:border-white/30 backdrop-blur-md"
                >
                  <SwitchCamera className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setMirror((m) => !m)}
                  title="Flip camera mirror"
                  aria-label="Flip camera mirror"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#09090B]/80 text-zinc-200 hover:border-white/30 backdrop-blur-md"
                >
                  <FlipHorizontal className="h-3.5 w-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => changeSource(source === "camera" ? "demo" : "camera")}
              className="rounded-full border border-white/15 bg-[#09090B]/80 px-3 py-1 text-[11px] font-mono uppercase tracking-wider text-zinc-200 hover:border-[#C8FF00]/60 hover:text-[#C8FF00] backdrop-blur-md transition"
            >
              {source === "camera" ? "Use Sim" : "Use Cam"}
            </button>
          </div>
        </div>

        {/* Hybrid Circuit Switch Banner */}
        {category === "hybrid" && hud.hybridSwitchFlash && (
          <div className="pointer-events-none absolute inset-x-0 top-16 flex justify-center">
            <div className="animate-slide-up rounded-2xl border border-[#00D8FF]/60 bg-[#00D8FF]/20 px-6 py-2.5 backdrop-blur-md shadow-[0_0_40px_rgba(0,216,255,0.45)]">
              <div className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wider text-white">
                Switch To{" "}
                {hud.targetExercise === "squat"
                  ? "Squats"
                  : hud.targetExercise === "situp"
                    ? "Sit-Ups"
                    : "Push-Ups"}
                !
              </div>
            </div>
          </div>
        )}

        {/* Kinetic Rep Popup */}
        {repPopup && (
          <div
            key={repPopup.id}
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <div className="animate-rep-pop text-center">
              <div
                className={`font-display text-5xl sm:text-6xl font-extrabold uppercase tracking-tight drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)] ${
                  repPopup.tone === "cyan"
                    ? "text-[#00D8FF]"
                    : repPopup.tone === "volt"
                      ? "text-[#C8FF00]"
                      : "text-[#FF5A36]"
                }`}
              >
                {repPopup.label}
              </div>
              <div className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-white drop-shadow">
                {repPopup.sub}
              </div>
            </div>
          </div>
        )}

        {/* Vertical Depth Gauge */}
        <div className="pointer-events-none absolute right-3.5 top-16 bottom-16 flex flex-col items-center gap-1.5">
          <span className="font-mono text-[9px] uppercase text-zinc-400">Depth</span>
          <div className="relative flex-1 w-2.5 rounded-full bg-white/[0.1] overflow-hidden backdrop-blur-sm">
            <div
              className="absolute bottom-0 inset-x-0 rounded-full transition-[height] duration-75"
              style={{
                height: `${hud.depthPct}%`,
                backgroundColor:
                  hud.depthPct >= 82 ? "#00D8FF" : catMeta.accent,
              }}
            />
          </div>
          <span className="font-mono text-[10px] font-bold text-white tabular-nums">
            {hud.depthPct}%
          </span>
        </div>

        {/* Bottom HUD Bar */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3 rounded-2xl border border-white/[0.1] bg-[#09090B]/85 px-3 sm:px-4 py-2 backdrop-blur-md">
            <div>
              <div className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                {category === "freeform" ? "Live Move" : "Active Target"}
              </div>
              <div className="font-display text-lg sm:text-xl font-bold uppercase leading-none text-white">
                {hud.exercise === "squat"
                  ? "Squats"
                  : hud.exercise === "situp"
                    ? "Sit-Ups"
                    : "Push-Ups"}
              </div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <div>
              <div className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                Phase
              </div>
              <div className="font-mono text-xs sm:text-sm font-bold" style={{ color: catMeta.accent }}>
                {hud.phase}
              </div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <div>
              <div className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                Angle
              </div>
              <div className="font-mono text-xs sm:text-sm font-bold text-white tabular-nums">
                {hud.angleDeg}°
              </div>
            </div>
            {typeof liveScore === "number" && (
              <>
                <div className="h-7 w-px bg-white/10" />
                <div>
                  <div className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                    Points
                  </div>
                  <div className="font-mono text-xs sm:text-sm font-bold text-[#C8FF00] tabular-nums">
                    {liveScore.toLocaleString()}
                    {typeof opponentScore === "number" && (
                      <span className="text-[#FF5A36] ml-1">
                        vs {opponentScore.toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          <div
            className={`hidden sm:flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium backdrop-blur-md ${
              hud.formCueTone === "good"
                ? "border-[#C8FF00]/40 bg-[#09090B]/85 text-[#C8FF00]"
                : hud.formCueTone === "warn"
                  ? "border-[#FF5A36]/40 bg-[#09090B]/85 text-[#FF5A36]"
                  : "border-white/[0.1] bg-[#09090B]/85 text-zinc-200"
            }`}
          >
            <Zap className="h-3.5 w-3.5 shrink-0" />
            <span>{hud.formCue}</span>
          </div>
        </div>
      </div>

      {/* Full-body Push-Up Tracker Strip: Hands · Chest · Head · Body */}
      {hud.exercise === "pushup" && hud.pushupTelemetry && (
        <div className="grid grid-cols-4 gap-2 rounded-2xl border border-[#10B981]/25 bg-[#111114] p-2.5">
          {[
            {
              label: "Hands",
              ok: hud.pushupTelemetry.handsOk,
              detail: hud.pushupTelemetry.handsOk
                ? "Planted"
                : `Drift ${hud.pushupTelemetry.handDriftPct}%`,
            },
            {
              label: "Chest",
              ok: hud.pushupTelemetry.chestOk,
              detail: `${hud.pushupTelemetry.chestDropPct}% drop`,
            },
            {
              label: "Head",
              ok: hud.pushupTelemetry.headOk,
              detail: hud.pushupTelemetry.headBobOnly
                ? "Bob only!"
                : `${hud.pushupTelemetry.headDropPct}% sync`,
            },
            {
              label: "Body",
              ok: hud.pushupTelemetry.bodyOk,
              detail: hud.pushupTelemetry.bodyOk
                ? "Front plank"
                : "Get flat",
            },
          ].map((part) => (
            <div
              key={part.label}
              className={`rounded-xl border px-2 py-1.5 text-center transition ${
                part.ok
                  ? "border-[#10B981]/40 bg-[#10B981]/10"
                  : "border-[#FF5A36]/45 bg-[#FF5A36]/10"
              }`}
            >
              <div
                className={`flex items-center justify-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider ${
                  part.ok ? "text-[#10B981]" : "text-[#FF5A36]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    part.ok ? "bg-[#10B981]" : "bg-[#FF5A36]"
                  }`}
                />
                {part.label}
              </div>
              <div className="mt-0.5 truncate font-mono text-[10px] text-zinc-300 tabular-nums">
                {part.detail}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Simulator interactive control bar */}
      {source === "demo" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FACC15]/25 bg-[#111114] px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-zinc-300">
            <Cpu className="h-4 w-4 text-[#FACC15]" />
            <span>
              <strong className="text-white">Motion Simulator active</strong> — Hold{" "}
              <kbd className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white">
                Space
              </kbd>{" "}
              or button below to drive reps through the real AI angle engine.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {category === "freeform" && (
              <div className="flex rounded-lg border border-white/10 bg-[#09090B] p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setFreeformDemoEx("squat")}
                  className={`rounded-md px-2.5 py-1 ${
                    freeformDemoEx === "squat"
                      ? "bg-[#C8FF00] text-[#09090B]"
                      : "text-zinc-400"
                  }`}
                >
                  Squat
                </button>
                <button
                  type="button"
                  onClick={() => setFreeformDemoEx("situp")}
                  className={`rounded-md px-2.5 py-1 ${
                    freeformDemoEx === "situp"
                      ? "bg-[#FF5A36] text-white"
                      : "text-zinc-400"
                  }`}
                >
                  Sit-Up
                </button>
                <button
                  type="button"
                  onClick={() => setFreeformDemoEx("pushup")}
                  className={`rounded-md px-2.5 py-1 ${
                    freeformDemoEx === "pushup"
                      ? "bg-[#10B981] text-[#09090B]"
                      : "text-zinc-400"
                  }`}
                >
                  Push-Up
                </button>
              </div>
            )}

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                setDemoHold(true);
              }}
              onPointerUp={() => setDemoHold(false)}
              onPointerCancel={() => setDemoHold(false)}
              onPointerLeave={() => setDemoHold(false)}
              onContextMenu={(e) => e.preventDefault()}
              disabled={!active}
              style={{ touchAction: "none" }}
              className="rounded-xl bg-[#C8FF00] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#09090B] select-none active:scale-95 disabled:opacity-40 transition"
            >
              Hold Rep
            </button>

            <button
              type="button"
              onClick={() => setAutoDemo((v) => !v)}
              disabled={!active}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
                autoDemo
                  ? "border-[#00D8FF]/50 bg-[#00D8FF]/15 text-[#00D8FF]"
                  : "border-white/15 bg-white/[0.04] text-zinc-200 hover:bg-white/[0.08]"
              }`}
            >
              {autoDemo ? (
                <>
                  <Square className="h-3 w-3 fill-current" />
                  Stop Pace
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 fill-current" />
                  Auto Pace
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Compact mobile setup cue */}
      <div className="sm:hidden rounded-xl border border-white/[0.08] bg-[#111114] px-3.5 py-2 text-xs text-zinc-300">
        {hud.formCue}
      </div>
    </div>
  );
}
