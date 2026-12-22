import { CATEGORIES } from "@/lib/catalog";
import {
  angleBetween,
  clamp,
  isVisible,
  LM,
  quantizeCompactPose,
  smoothValue,
  torsoHorizontalAngle,
} from "@/lib/pose/math";
import type {
  CategoryId,
  ExerciseKind,
  ExercisePhase,
  NormalizedPoint,
  PoseEngineSnapshot,
  RepEvent,
  RepQuality,
  SensitivityLevel,
} from "@/types/game";

interface Thresholds {
  squatTop: number;
  squatEnterDown: number;
  squatGoodBottom: number;
  squatPerfectBottom: number;
  situpFlatHip: number;
  situpFlatTorso: number;
  situpGoodCrunch: number;
  situpPerfectCrunch: number;
  situpMinTorsoRise: number;
  pushupTop: number;
  pushupEnterDown: number;
  pushupGoodBottom: number;
  pushupPerfectBottom: number;
}

const THRESHOLDS: Record<SensitivityLevel, Thresholds> = {
  strict: {
    squatTop: 158,
    squatEnterDown: 136,
    squatGoodBottom: 102,
    squatPerfectBottom: 88,
    situpFlatHip: 132,
    situpFlatTorso: 24,
    situpGoodCrunch: 78,
    situpPerfectCrunch: 62,
    situpMinTorsoRise: 56,
    pushupTop: 156,
    pushupEnterDown: 136,
    pushupGoodBottom: 102,
    pushupPerfectBottom: 88,
  },
  standard: {
    squatTop: 152,
    squatEnterDown: 138,
    squatGoodBottom: 112,
    squatPerfectBottom: 95,
    situpFlatHip: 122,
    situpFlatTorso: 29,
    situpGoodCrunch: 88,
    situpPerfectCrunch: 72,
    situpMinTorsoRise: 48,
    pushupTop: 150,
    pushupEnterDown: 135,
    pushupGoodBottom: 112,
    pushupPerfectBottom: 95,
  },
  accessible: {
    squatTop: 146,
    squatEnterDown: 136,
    squatGoodBottom: 122,
    squatPerfectBottom: 106,
    situpFlatHip: 115,
    situpFlatTorso: 34,
    situpGoodCrunch: 96,
    situpPerfectCrunch: 80,
    situpMinTorsoRise: 42,
    pushupTop: 144,
    pushupEnterDown: 132,
    pushupGoodBottom: 122,
    pushupPerfectBottom: 106,
  },
};

const HYBRID_CYCLE: ExerciseKind[] = ["squat", "situp", "pushup"];

export class RepEngine {
  private category: CategoryId;
  private sensitivity: SensitivityLevel;

  private squats = 0;
  private situps = 0;
  private pushups = 0;
  private weightedScore = 0;
  private perfectReps = 0;
  private goodReps = 0;
  private shallowReps = 0;
  private combo = 0;
  private bestCombo = 0;
  private qualitySum = 0;
  private qualityCount = 0;

  private smoothedKnee: number | null = null;
  private smoothedHip: number | null = null;
  private smoothedTorsoHoriz: number | null = null;
  private smoothedElbow: number | null = null;

  private squatState: "up" | "down" = "up";
  private squatMinKnee = 180;
  private squatRepStartMs = 0;
  private squatLastRepMs = 0;

  private situpState: "flat" | "up" = "flat";
  private situpMinHip = 180;
  private situpMaxTorso = 0;
  private situpRepStartMs = 0;
  private situpLastRepMs = 0;

  private pushupState: "up" | "down" = "up";
  private pushupMinElbow = 180;
  private pushupRepStartMs = 0;
  private pushupLastRepMs = 0;

  private hybridBlockCount = 0;
  private hybridTarget: ExerciseKind = "squat";
  private hybridFlashUntil = 0;

  private lastExerciseDone: ExerciseKind | null = null;
  private freeformMode: ExerciseKind = "squat";
  private lastRep: RepEvent | null = null;
  private repFlashUntil = 0;
  private repTimestamps: number[] = [];

  private currentFormCue = "Align full body inside the frame to start";
  private currentFormTone: "good" | "warn" | "info" = "info";

  constructor(category: CategoryId = "squats", sensitivity: SensitivityLevel = "standard") {
    this.category = category;
    this.sensitivity = sensitivity;
    this.hybridTarget =
      category === "situps" ? "situp" : category === "pushups" ? "pushup" : "squat";
  }

  public setConfig(category: CategoryId, sensitivity: SensitivityLevel) {
    this.category = category;
    this.sensitivity = sensitivity;
  }

  public reset() {
    this.squats = 0;
    this.situps = 0;
    this.pushups = 0;
    this.weightedScore = 0;
    this.perfectReps = 0;
    this.goodReps = 0;
    this.shallowReps = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.qualitySum = 0;
    this.qualityCount = 0;
    this.smoothedKnee = null;
    this.smoothedHip = null;
    this.smoothedTorsoHoriz = null;
    this.smoothedElbow = null;
    this.squatState = "up";
    this.squatMinKnee = 180;
    this.squatRepStartMs = 0;
    this.squatLastRepMs = 0;
    this.situpState = "flat";
    this.situpMinHip = 180;
    this.situpMaxTorso = 0;
    this.situpRepStartMs = 0;
    this.situpLastRepMs = 0;
    this.pushupState = "up";
    this.pushupMinElbow = 180;
    this.pushupRepStartMs = 0;
    this.pushupLastRepMs = 0;
    this.hybridBlockCount = 0;
    this.hybridTarget =
      this.category === "situps"
        ? "situp"
        : this.category === "pushups"
          ? "pushup"
          : "squat";
    this.hybridFlashUntil = 0;
    this.lastExerciseDone = null;
    this.freeformMode = "squat";
    this.lastRep = null;
    this.repFlashUntil = 0;
    this.repTimestamps = [];
    this.currentFormCue = "Align full body inside the frame to start";
    this.currentFormTone = "info";
  }

  private getExpectedExercise(): ExerciseKind {
    if (this.category === "squats") return "squat";
    if (this.category === "situps") return "situp";
    if (this.category === "pushups") return "pushup";
    if (this.category === "hybrid") return this.hybridTarget;
    return this.lastExerciseDone ?? "squat";
  }

  private recordRep(
    exercise: ExerciseKind,
    quality: RepQuality,
    depthPct: number,
    durationMs: number,
    now: number
  ): RepEvent {
    const isValid = quality !== "SHALLOW";
    if (isValid) {
      if (exercise === "squat") this.squats += 1;
      else if (exercise === "situp") this.situps += 1;
      else this.pushups += 1;
      this.combo += 1;
      if (this.combo > this.bestCombo) this.bestCombo = this.combo;
      this.repTimestamps.push(now);
      if (quality === "PERFECT") this.perfectReps += 1;
      else this.goodReps += 1;
    } else {
      this.shallowReps += 1;
      this.combo = 0;
    }

    const qualityVal = quality === "PERFECT" ? 100 : quality === "GOOD" ? 80 : 40;
    this.qualitySum += qualityVal;
    this.qualityCount += 1;

    // Score calculation: valid reps earn base 100, PERFECT +25%, combo multiplier, switch bonus
    let repScore = 0;
    if (isValid) {
      repScore = quality === "PERFECT" ? 125 : 100;
      const comboMult = 1 + Math.min(0.5, Math.floor(this.combo / 3) * 0.1);
      const switchBonus =
        this.category === "freeform" &&
        this.lastExerciseDone !== null &&
        this.lastExerciseDone !== exercise
          ? 1.3
          : 1;
      repScore = Math.round(repScore * comboMult * switchBonus);
      this.weightedScore += repScore;
      this.lastExerciseDone = exercise;
      this.repFlashUntil = now + 520;

      if (this.category === "hybrid") {
        const block = CATEGORIES.hybrid.hybridBlockSize ?? 10;
        this.hybridBlockCount += 1;
        if (this.hybridBlockCount >= block) {
          this.hybridBlockCount = 0;
          const idx = HYBRID_CYCLE.indexOf(this.hybridTarget);
          this.hybridTarget = HYBRID_CYCLE[(idx + 1) % HYBRID_CYCLE.length];
          this.hybridFlashUntil = now + 2200;
          // reset opposing detector states cleanly on switch
          this.squatState = "up";
          this.situpState = "flat";
          this.pushupState = "up";
        }
      }
    }

    const ev: RepEvent = {
      exercise,
      quality,
      score: repScore,
      combo: this.combo,
      depthPct: Math.round(depthPct),
      durationMs: Math.round(durationMs),
      timestamp: now,
    };
    this.lastRep = ev;
    return ev;
  }

  public process(
    landmarks: NormalizedPoint[] | null,
    now = performance.now(),
    allowCounting = true
  ): PoseEngineSnapshot {
    // prune RPM window (last 20s)
    this.repTimestamps = this.repTimestamps.filter((t) => now - t <= 20_000);
    const rpm =
      this.repTimestamps.length >= 2
        ? Math.round(
            (this.repTimestamps.length /
              Math.max(4, (now - this.repTimestamps[0]) / 1000)) *
              60
          )
        : this.repTimestamps.length * 6;

    const th = THRESHOLDS[this.sensitivity];
    const targetExercise = this.getExpectedExercise();

    if (!landmarks || landmarks.length < 29) {
      return {
        exercise: targetExercise,
        targetExercise,
        phase: "READY",
        angleDeg: 180,
        secondaryAngleDeg: 0,
        depthPct: 0,
        bodyVisible: false,
        framingMessage: "No body detected — step into camera view",
        formCue: "Good lighting & clear floor space improves AI accuracy",
        formCueTone: "info",
        squats: this.squats,
        situps: this.situps,
        pushups: this.pushups,
        totalReps: this.squats + this.situps + this.pushups,
        weightedScore: this.weightedScore,
        perfectReps: this.perfectReps,
        goodReps: this.goodReps,
        shallowReps: this.shallowReps,
        combo: this.combo,
        bestCombo: this.bestCombo,
        avgFormPct: this.qualityCount ? Math.round(this.qualitySum / this.qualityCount) : 100,
        rpm,
        hybridSwitchProgress: this.hybridBlockCount,
        hybridSwitchFlash: now < this.hybridFlashUntil,
        lastRep: this.lastRep,
        compactPose: [],
        sideDetected: "none",
      };
    }

    const ls = landmarks[LM.LEFT_SHOULDER];
    const rs = landmarks[LM.RIGHT_SHOULDER];
    const le = landmarks[LM.LEFT_ELBOW];
    const re = landmarks[LM.RIGHT_ELBOW];
    const lw = landmarks[LM.LEFT_WRIST];
    const rw = landmarks[LM.RIGHT_WRIST];
    const lh = landmarks[LM.LEFT_HIP];
    const rh = landmarks[LM.RIGHT_HIP];
    const lk = landmarks[LM.LEFT_KNEE];
    const rk = landmarks[LM.RIGHT_KNEE];
    const la = landmarks[LM.LEFT_ANKLE];
    const ra = landmarks[LM.RIGHT_ANKLE];

    const leftSquatOk = isVisible(lh) && isVisible(lk) && isVisible(la);
    const rightSquatOk = isVisible(rh) && isVisible(rk) && isVisible(ra);
    const leftSitupOk = isVisible(ls) && isVisible(lh) && isVisible(lk);
    const rightSitupOk = isVisible(rs) && isVisible(rh) && isVisible(rk);
    const leftPushupOk = isVisible(ls) && isVisible(le) && isVisible(lw);
    const rightPushupOk = isVisible(rs) && isVisible(re) && isVisible(rw);

    let sideDetected: "left" | "right" | "both" | "none" = "none";
    if (
      (leftSquatOk && rightSquatOk) ||
      (leftSitupOk && rightSitupOk) ||
      (leftPushupOk && rightPushupOk)
    ) {
      sideDetected = "both";
    } else if (leftSquatOk || leftSitupOk || leftPushupOk) {
      sideDetected = "left";
    } else if (rightSquatOk || rightSitupOk || rightPushupOk) {
      sideDetected = "right";
    }

    // Compute elbow angle for push-up tracking
    let rawElbow = 180;
    let pushupArmsOk = false;
    if (leftPushupOk && rightPushupOk) {
      rawElbow = (angleBetween(ls, le, lw) + angleBetween(rs, re, rw)) / 2;
      pushupArmsOk = true;
    } else if (leftPushupOk) {
      rawElbow = angleBetween(ls, le, lw);
      pushupArmsOk = true;
    } else if (rightPushupOk) {
      rawElbow = angleBetween(rs, re, rw);
      pushupArmsOk = true;
    }

    // Compute knee angle for squat tracking
    let rawKnee = 180;
    let squatBodyOk = false;
    if (leftSquatOk && rightSquatOk) {
      rawKnee = (angleBetween(lh, lk, la) + angleBetween(rh, rk, ra)) / 2;
      squatBodyOk = true;
    } else if (leftSquatOk) {
      rawKnee = angleBetween(lh, lk, la);
      squatBodyOk = true;
    } else if (rightSquatOk) {
      rawKnee = angleBetween(rh, rk, ra);
      squatBodyOk = true;
    }

    // Compute shoulder-hip-knee & horizontal torso angle for sit-up tracking
    let rawHip = 180;
    let rawTorsoHoriz = 90;
    let situpBodyOk = false;
    if (leftSitupOk && rightSitupOk) {
      rawHip = (angleBetween(ls, lh, lk) + angleBetween(rs, rh, rk)) / 2;
      rawTorsoHoriz =
        (torsoHorizontalAngle(ls, lh) + torsoHorizontalAngle(rs, rh)) / 2;
      situpBodyOk = true;
    } else if (leftSitupOk) {
      rawHip = angleBetween(ls, lh, lk);
      rawTorsoHoriz = torsoHorizontalAngle(ls, lh);
      situpBodyOk = true;
    } else if (rightSitupOk) {
      rawHip = angleBetween(rs, rh, rk);
      rawTorsoHoriz = torsoHorizontalAngle(rs, rh);
      situpBodyOk = true;
    }

    const kneeDeg = smoothValue(this.smoothedKnee, rawKnee, 0.38);
    const hipDeg = smoothValue(this.smoothedHip, rawHip, 0.36);
    const torsoDeg = smoothValue(this.smoothedTorsoHoriz, rawTorsoHoriz, 0.34);
    const elbowDeg = smoothValue(this.smoothedElbow, rawElbow, 0.38);
    this.smoothedKnee = kneeDeg;
    this.smoothedHip = hipDeg;
    this.smoothedTorsoHoriz = torsoDeg;
    this.smoothedElbow = elbowDeg;

    // Infer active exercise in freeform mode using floor-plane vs standing vs plank geometry + mid-rep lock
    let activeExercise: ExerciseKind = targetExercise;
    if (this.category === "freeform") {
      if (this.situpState === "up") {
        activeExercise = "situp";
      } else if (this.pushupState === "down") {
        activeExercise = "pushup";
      } else if (this.squatState === "down") {
        activeExercise = "squat";
      } else {
        const refHip = leftSitupOk ? lh : rh;
        const refKnee = leftSitupOk ? lk : rk;
        const refAnkle = leftSquatOk ? la : ra;
        const refShoulder = leftPushupOk || leftSitupOk ? ls : rs;
        const refWrist = leftPushupOk ? lw : rw;
        const hasAnkle = leftSquatOk || rightSquatOk;
        const handsBelowShoulders =
          pushupArmsOk && refWrist.y - refShoulder.y > 0.08;
        const legsHorizontalFloor =
          situpBodyOk &&
          (refKnee.y <= refHip.y + 0.04 ||
            (hasAnkle && Math.abs(refAnkle.y - refHip.y) < 0.12));
        const torsoHorizontal =
          situpBodyOk &&
          torsoDeg < 58 &&
          Math.abs(refShoulder.y - refHip.y) <
            Math.abs(refShoulder.x - refHip.x) * 1.65;

        if (
          pushupArmsOk &&
          handsBelowShoulders &&
          torsoDeg < 52 &&
          (!situpBodyOk || hipDeg > 132)
        ) {
          this.freeformMode = "pushup";
        } else if (legsHorizontalFloor || torsoHorizontal) {
          this.freeformMode = "situp";
        } else if (hasAnkle && refAnkle.y - refHip.y > 0.18 && torsoDeg >= 55) {
          this.freeformMode = "squat";
        }
        activeExercise = this.freeformMode;
      }
    }

    let phase: ExercisePhase = "UP";
    let angleDeg = kneeDeg;
    let secondaryAngleDeg = torsoDeg;
    let depthPct = 0;
    let bodyVisible = false;
    let framingMessage = "BODY LOCKED";

    // ----- SQUAT DETECTOR -----
    const shouldEvalSquat =
      this.category === "squats" ||
      (this.category === "hybrid" && this.hybridTarget === "squat") ||
      (this.category === "freeform" && activeExercise === "squat");

    if (shouldEvalSquat) {
      bodyVisible = squatBodyOk;
      angleDeg = kneeDeg;
      secondaryAngleDeg = torsoDeg;
      depthPct = clamp(((th.squatTop - kneeDeg) / (th.squatTop - th.squatPerfectBottom)) * 100, 0, 100);

      if (!squatBodyOk) {
        framingMessage = "Step back — hips, knees & ankles required";
        this.currentFormCue = "Show full lower body for accurate squat depth";
        this.currentFormTone = "warn";
      } else if (allowCounting) {
        if (this.squatState === "up") {
          phase = "UP";
          if (kneeDeg < th.squatEnterDown) {
            this.squatState = "down";
            this.squatMinKnee = kneeDeg;
            this.squatRepStartMs = now;
            this.currentFormCue = "Drop hips below knees with chest proud";
            this.currentFormTone = "info";
          }
        } else {
          phase = kneeDeg <= th.squatGoodBottom ? "HOLD" : "DOWN";
          if (kneeDeg < this.squatMinKnee) {
            this.squatMinKnee = kneeDeg;
          }
          if (this.squatMinKnee <= th.squatPerfectBottom) {
            this.currentFormCue = "Deep squat locked — DRIVE UP!";
            this.currentFormTone = "good";
          } else if (this.squatMinKnee <= th.squatGoodBottom) {
            this.currentFormCue = "Good depth — drive through heels!";
            this.currentFormTone = "good";
          }

          if (kneeDeg >= th.squatTop) {
            const duration = now - this.squatRepStartMs;
            const cooldownOk = now - this.squatLastRepMs >= 420;
            if (cooldownOk && duration >= 280) {
              const peakDepth = clamp(
                ((th.squatTop - this.squatMinKnee) /
                  (th.squatTop - th.squatPerfectBottom)) *
                  100,
                0,
                100
              );
              let quality: RepQuality = "SHALLOW";
              if (this.squatMinKnee <= th.squatPerfectBottom) quality = "PERFECT";
              else if (this.squatMinKnee <= th.squatGoodBottom) quality = "GOOD";

              if (quality !== "SHALLOW" || duration >= 500) {
                this.recordRep("squat", quality, peakDepth, duration, now);
                this.squatLastRepMs = now;
                if (quality === "PERFECT") {
                  this.currentFormCue = "PERFECT SQUAT · +25% bonus!";
                  this.currentFormTone = "good";
                } else if (quality === "GOOD") {
                  this.currentFormCue = "CLEAN REP · Push deeper for PERFECT";
                  this.currentFormTone = "good";
                } else {
                  this.currentFormCue = "SHALLOW · Go lower next rep";
                  this.currentFormTone = "warn";
                }
              }
            }
            this.squatState = "up";
            this.squatMinKnee = 180;
          }
        }
      }
    }

    // ----- SIT-UP DETECTOR -----
    const shouldEvalSitup =
      this.category === "situps" ||
      (this.category === "hybrid" && this.hybridTarget === "situp") ||
      (this.category === "freeform" && activeExercise === "situp");

    if (shouldEvalSitup) {
      bodyVisible = situpBodyOk;
      angleDeg = hipDeg;
      secondaryAngleDeg = torsoDeg;
      depthPct = clamp(((th.situpFlatHip - hipDeg) / (th.situpFlatHip - th.situpPerfectCrunch)) * 100, 0, 100);

      if (!situpBodyOk) {
        framingMessage = "Side view — shoulders, hips & knees required";
        this.currentFormCue = "Lie perpendicular to camera with knees bent";
        this.currentFormTone = "warn";
      } else if (allowCounting) {
        if (this.situpState === "flat") {
          phase = "UP";
          if (hipDeg < th.situpFlatHip - 10 || torsoDeg > th.situpFlatTorso + 8) {
            this.situpState = "up";
            this.situpMinHip = hipDeg;
            this.situpMaxTorso = torsoDeg;
            this.situpRepStartMs = now;
            this.currentFormCue = "Curl torso up toward knees";
            this.currentFormTone = "info";
          }
        } else {
          phase = hipDeg <= th.situpGoodCrunch ? "HOLD" : "DOWN";
          if (hipDeg < this.situpMinHip) this.situpMinHip = hipDeg;
          if (torsoDeg > this.situpMaxTorso) this.situpMaxTorso = torsoDeg;

          if (this.situpMinHip <= th.situpPerfectCrunch) {
            this.currentFormCue = "Full crunch locked — lower shoulders back";
            this.currentFormTone = "good";
          }

          const returnedFlat =
            hipDeg >= th.situpFlatHip || torsoDeg <= th.situpFlatTorso;
          if (returnedFlat) {
            const duration = now - this.situpRepStartMs;
            const cooldownOk = now - this.situpLastRepMs >= 450;
            if (cooldownOk && duration >= 320) {
              const peakDepth = clamp(
                ((th.situpFlatHip - this.situpMinHip) /
                  (th.situpFlatHip - th.situpPerfectCrunch)) *
                  100,
                0,
                100
              );
              let quality: RepQuality = "SHALLOW";
              if (
                this.situpMinHip <= th.situpPerfectCrunch ||
                this.situpMaxTorso >= th.situpMinTorsoRise + 10
              ) {
                quality = "PERFECT";
              } else if (
                this.situpMinHip <= th.situpGoodCrunch ||
                this.situpMaxTorso >= th.situpMinTorsoRise
              ) {
                quality = "GOOD";
              }

              if (quality !== "SHALLOW" || duration >= 520) {
                this.recordRep("situp", quality, peakDepth, duration, now);
                this.situpLastRepMs = now;
                if (quality === "PERFECT") {
                  this.currentFormCue = "PERFECT SIT-UP · Core locked!";
                  this.currentFormTone = "good";
                } else if (quality === "GOOD") {
                  this.currentFormCue = "CLEAN SIT-UP · Higher crunch for bonus";
                  this.currentFormTone = "good";
                } else {
                  this.currentFormCue = "SHALLOW · Come closer to knees";
                  this.currentFormTone = "warn";
                }
              }
            }
            this.situpState = "flat";
            this.situpMinHip = 180;
            this.situpMaxTorso = 0;
          }
        }
      }
    }

    // ----- PUSH-UP DETECTOR -----
    const shouldEvalPushup =
      this.category === "pushups" ||
      (this.category === "hybrid" && this.hybridTarget === "pushup") ||
      (this.category === "freeform" && activeExercise === "pushup");

    if (shouldEvalPushup) {
      const refHipP = isVisible(lh) ? lh : isVisible(rh) ? rh : null;
      const refShoulderP = isVisible(ls) ? ls : isVisible(rs) ? rs : null;
      const refAnkleP = isVisible(la) ? la : isVisible(ra) ? ra : null;
      const standingUpright =
        refHipP !== null &&
        refShoulderP !== null &&
        refAnkleP !== null &&
        torsoDeg >= 60 &&
        refHipP.y - refShoulderP.y > 0.22 &&
        refAnkleP.y - refHipP.y > 0.16;

      const pushupBodyOk = pushupArmsOk && !standingUpright;
      bodyVisible = pushupBodyOk;
      angleDeg = elbowDeg;
      secondaryAngleDeg = torsoDeg;
      depthPct = clamp(
        ((th.pushupTop - elbowDeg) / (th.pushupTop - th.pushupPerfectBottom)) * 100,
        0,
        100
      );

      if (!pushupArmsOk) {
        framingMessage = "Show wrists, elbows & shoulders in plank";
        this.currentFormCue = "Angle camera low to your side or 45° front";
        this.currentFormTone = "warn";
      } else if (standingUpright) {
        framingMessage = "Drop into plank position to start";
        this.currentFormCue = "Hold a flat plank — standing reps are ignored";
        this.currentFormTone = "warn";
      } else if (allowCounting) {
        if (this.pushupState === "up") {
          phase = "UP";
          if (elbowDeg < th.pushupEnterDown) {
            this.pushupState = "down";
            this.pushupMinElbow = elbowDeg;
            this.pushupRepStartMs = now;
            this.currentFormCue = "Lower chest smoothly with elbows tucked";
            this.currentFormTone = "info";
          }
        } else {
          phase = elbowDeg <= th.pushupGoodBottom ? "HOLD" : "DOWN";
          if (elbowDeg < this.pushupMinElbow) {
            this.pushupMinElbow = elbowDeg;
          }
          if (this.pushupMinElbow <= th.pushupPerfectBottom) {
            this.currentFormCue = "Full depth locked — PRESS UP!";
            this.currentFormTone = "good";
          } else if (this.pushupMinElbow <= th.pushupGoodBottom) {
            this.currentFormCue = "Good chest depth — lock arms at top!";
            this.currentFormTone = "good";
          }

          if (elbowDeg >= th.pushupTop) {
            const duration = now - this.pushupRepStartMs;
            const cooldownOk = now - this.pushupLastRepMs >= 380;
            if (cooldownOk && duration >= 260) {
              const peakDepth = clamp(
                ((th.pushupTop - this.pushupMinElbow) /
                  (th.pushupTop - th.pushupPerfectBottom)) *
                  100,
                0,
                100
              );
              let quality: RepQuality = "SHALLOW";
              if (this.pushupMinElbow <= th.pushupPerfectBottom) quality = "PERFECT";
              else if (this.pushupMinElbow <= th.pushupGoodBottom) quality = "GOOD";

              if (quality !== "SHALLOW" || duration >= 460) {
                this.recordRep("pushup", quality, peakDepth, duration, now);
                this.pushupLastRepMs = now;
                if (quality === "PERFECT") {
                  this.currentFormCue = "PERFECT PUSH-UP · +25% bonus!";
                  this.currentFormTone = "good";
                } else if (quality === "GOOD") {
                  this.currentFormCue = "CLEAN PUSH-UP · Lower chest for bonus";
                  this.currentFormTone = "good";
                } else {
                  this.currentFormCue = "SHALLOW · Bend elbows past 90° next rep";
                  this.currentFormTone = "warn";
                }
              }
            }
            this.pushupState = "up";
            this.pushupMinElbow = 180;
          }
        }
      }
    }

    if (now < this.repFlashUntil) {
      phase = "REP";
    }

    return {
      exercise: activeExercise,
      targetExercise,
      phase,
      angleDeg: Math.round(angleDeg),
      secondaryAngleDeg: Math.round(secondaryAngleDeg),
      depthPct: Math.round(depthPct),
      bodyVisible,
      framingMessage,
      formCue: this.currentFormCue,
      formCueTone: this.currentFormTone,
      squats: this.squats,
      situps: this.situps,
      pushups: this.pushups,
      totalReps: this.squats + this.situps + this.pushups,
      weightedScore: this.weightedScore,
      perfectReps: this.perfectReps,
      goodReps: this.goodReps,
      shallowReps: this.shallowReps,
      combo: this.combo,
      bestCombo: this.bestCombo,
      avgFormPct: this.qualityCount
        ? Math.round(this.qualitySum / this.qualityCount)
        : 100,
      rpm,
      hybridSwitchProgress: this.hybridBlockCount,
      hybridSwitchFlash: now < this.hybridFlashUntil,
      lastRep: this.lastRep,
      compactPose: quantizeCompactPose(landmarks),
      sideDetected,
    };
  }
}
