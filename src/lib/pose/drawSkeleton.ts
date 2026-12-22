import {
  COMPACT_BONES,
  dequantizeCompactPose,
  isVisible,
  LM,
  POSE_BONES,
} from "@/lib/pose/math";
import type {
  CompactPosePacket,
  ExerciseKind,
  NormalizedPoint,
  SkeletonTheme,
} from "@/types/game";

export function drawPlayerSkeleton(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  landmarks: NormalizedPoint[],
  theme: SkeletonTheme,
  options: {
    mirror?: boolean;
    exercise: ExerciseKind;
    angleDeg: number;
    depthPct: number;
    isRepFlash?: boolean;
  }
) {
  ctx.clearRect(0, 0, width, height);
  const mirror = options.mirror ?? false;
  const toX = (x: number) => (mirror ? (1 - x) * width : x * width);
  const toY = (y: number) => y * height;

  const primaryColor = options.isRepFlash
    ? "#FFFFFF"
    : options.depthPct >= 80
      ? theme.activeColor
      : theme.boneColor;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = options.isRepFlash ? "#C8FF00" : theme.glowColor;
  ctx.shadowBlur = options.isRepFlash ? 22 : 12;

  // Draw bones
  ctx.strokeStyle = primaryColor;
  ctx.lineWidth = Math.max(3, Math.round(width * 0.0055));
  for (const [aIdx, bIdx] of POSE_BONES) {
    const a = landmarks[aIdx];
    const b = landmarks[bIdx];
    if (!a || !b || !isVisible(a, 0.35) || !isVisible(b, 0.35)) continue;
    ctx.beginPath();
    ctx.moveTo(toX(a.x), toY(a.y));
    ctx.lineTo(toX(b.x), toY(b.y));
    ctx.stroke();
  }

  // Draw head halo ring
  const nose = landmarks[LM.NOSE];
  if (nose && isVisible(nose, 0.35)) {
    const r = Math.max(12, Math.round(width * 0.025));
    ctx.beginPath();
    ctx.arc(toX(nose.x), toY(nose.y), r, 0, Math.PI * 2);
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Draw joints
  ctx.shadowBlur = 8;
  const joints = [
    LM.LEFT_SHOULDER,
    LM.RIGHT_SHOULDER,
    LM.LEFT_ELBOW,
    LM.RIGHT_ELBOW,
    LM.LEFT_WRIST,
    LM.RIGHT_WRIST,
    LM.LEFT_HIP,
    LM.RIGHT_HIP,
    LM.LEFT_KNEE,
    LM.RIGHT_KNEE,
    LM.LEFT_ANKLE,
    LM.RIGHT_ANKLE,
  ];
  for (const idx of joints) {
    const p = landmarks[idx];
    if (!p || !isVisible(p, 0.35)) continue;
    const x = toX(p.x);
    const y = toY(p.y);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(4.5, width * 0.0072), 0, Math.PI * 2);
    ctx.fillStyle = theme.jointColor;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = primaryColor;
    ctx.stroke();
  }

  // Extra full-body push-up visual guides: HANDS anchor baseline, CHEST ring, and BODY plank line
  if (options.exercise === "pushup") {
    const ls = landmarks[LM.LEFT_SHOULDER];
    const rs = landmarks[LM.RIGHT_SHOULDER];
    const lw = landmarks[LM.LEFT_WRIST];
    const rw = landmarks[LM.RIGHT_WRIST];
    const lh = landmarks[LM.LEFT_HIP];
    const rh = landmarks[LM.RIGHT_HIP];
    const la = landmarks[LM.LEFT_ANKLE];
    const ra = landmarks[LM.RIGHT_ANKLE];

    const shoulderMid =
      isVisible(ls, 0.35) && isVisible(rs, 0.35)
        ? { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 }
        : isVisible(ls, 0.35)
          ? ls
          : isVisible(rs, 0.35)
            ? rs
            : null;
    const hipMid =
      isVisible(lh, 0.35) && isVisible(rh, 0.35)
        ? { x: (lh.x + rh.x) / 2, y: (lh.y + rh.y) / 2 }
        : isVisible(lh, 0.35)
          ? lh
          : isVisible(rh, 0.35)
            ? rh
            : null;
    const ankleMid =
      isVisible(la, 0.35) && isVisible(ra, 0.35)
        ? { x: (la.x + ra.x) / 2, y: (la.y + ra.y) / 2 }
        : isVisible(la, 0.35)
          ? la
          : isVisible(ra, 0.35)
            ? ra
            : null;

    ctx.save();
    ctx.shadowBlur = 0;

    // Hands floor anchor line + dual glowing wrist pads
    const visibleWrists = [lw, rw].filter((w) => isVisible(w, 0.35));
    if (visibleWrists.length > 0) {
      const floorY =
        visibleWrists.reduce((acc, w) => acc + toY(w.y), 0) / visibleWrists.length;
      ctx.strokeStyle = "rgba(16, 185, 129, 0.55)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(width * 0.08, floorY);
      ctx.lineTo(width * 0.92, floorY);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const w of visibleWrists) {
        const wx = toX(w.x);
        const wy = toY(w.y);
        ctx.beginPath();
        ctx.arc(wx, wy, Math.max(9, width * 0.014), 0, Math.PI * 2);
        ctx.strokeStyle = "#10B981";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }

    // Body plank line (chest -> hips -> ankles)
    if (shoulderMid && hipMid) {
      ctx.strokeStyle = options.depthPct >= 75 ? "#00D8FF" : "rgba(250, 204, 21, 0.65)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.moveTo(toX(shoulderMid.x), toY(shoulderMid.y));
      ctx.lineTo(toX(hipMid.x), toY(hipMid.y));
      if (ankleMid) {
        ctx.lineTo(toX(ankleMid.x), toY(ankleMid.y));
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Chest sternum tracking ring + vertical drop guide to floor baseline + label
    if (shoulderMid) {
      const cx = toX(shoulderMid.x);
      const cy = toY(shoulderMid.y);
      const chestColor = options.depthPct >= 75 ? "#00D8FF" : "#FACC15";
      if (visibleWrists.length > 0) {
        const floorY =
          visibleWrists.reduce((acc, w) => acc + toY(w.y), 0) / visibleWrists.length;
        ctx.strokeStyle = chestColor;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(cx, cy + Math.max(10, width * 0.016));
        ctx.lineTo(cx, floorY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(10, width * 0.016), 0, Math.PI * 2);
      ctx.strokeStyle = chestColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.font = `700 ${Math.max(10, Math.round(width * 0.014))}px "JetBrains Mono", monospace`;
      ctx.fillStyle = chestColor;
      ctx.fillText("CHEST", cx + 14, cy - 10);
    }

    ctx.restore();
  }

  // Draw live angle callout badge next to tracked hinge joint (knee for squat, hip for situp, elbow for pushup)
  const hingeIdx =
    options.exercise === "squat"
      ? LM.LEFT_KNEE
      : options.exercise === "situp"
        ? LM.LEFT_HIP
        : LM.LEFT_ELBOW;
  const altHingeIdx =
    options.exercise === "squat"
      ? LM.RIGHT_KNEE
      : options.exercise === "situp"
        ? LM.RIGHT_HIP
        : LM.RIGHT_ELBOW;
  const hinge = isVisible(landmarks[hingeIdx], 0.4)
    ? landmarks[hingeIdx]
    : isVisible(landmarks[altHingeIdx], 0.4)
      ? landmarks[altHingeIdx]
      : null;

  if (hinge) {
    const hx = toX(hinge.x);
    const hy = toY(hinge.y);
    ctx.shadowBlur = 0;
    const label = `${Math.round(options.angleDeg)}°`;
    ctx.font = `700 ${Math.max(12, Math.round(width * 0.02))}px "JetBrains Mono", monospace`;
    const metrics = ctx.measureText(label);
    const bw = metrics.width + 14;
    const bh = 24;
    const bx = Math.min(width - bw - 8, Math.max(8, hx + 16));
    const by = Math.min(height - bh - 8, Math.max(8, hy - 12));

    ctx.fillStyle = "rgba(9, 9, 11, 0.85)";
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = primaryColor;
    ctx.textBaseline = "middle";
    ctx.fillText(label, bx + 7, by + bh / 2 + 0.5);
  }

  ctx.restore();
}

export function drawCompactSkeleton(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  packet: CompactPosePacket,
  color: string,
  options?: { pulse?: boolean; backgroundGrid?: boolean }
) {
  ctx.clearRect(0, 0, width, height);

  if (options?.backgroundGrid) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    const step = 28;
    for (let x = step; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    // subtle ground baseline
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath();
    ctx.moveTo(16, height * 0.87);
    ctx.lineTo(width - 16, height * 0.87);
    ctx.stroke();
    ctx.restore();
  }

  const pts = dequantizeCompactPose(packet);
  if (pts.length < 11) return;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = color;
  ctx.shadowBlur = options?.pulse ? 18 : 10;
  ctx.strokeStyle = options?.pulse ? "#FFFFFF" : color;
  ctx.lineWidth = Math.max(3, Math.round(width * 0.014));

  for (const [aIdx, bIdx] of COMPACT_BONES) {
    const a = pts[aIdx];
    const b = pts[bIdx];
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.x * width, a.y * height);
    ctx.lineTo(b.x * width, b.y * height);
    ctx.stroke();
  }

  // head ring
  const nose = pts[0];
  if (nose) {
    ctx.beginPath();
    ctx.arc(nose.x * width, nose.y * height, Math.max(9, width * 0.042), 0, Math.PI * 2);
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.shadowBlur = 4;
  for (let i = 1; i < pts.length; i++) {
    if (i === 11) continue; // skip internal midHip helper
    const p = pts[i];
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p.x * width, p.y * height, Math.max(3, width * 0.013), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
