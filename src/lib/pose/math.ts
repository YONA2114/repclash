import type { CompactPosePacket, NormalizedPoint } from "@/types/game";

// MediaPipe BlazePose 33-landmark indices
export const LM = {
  NOSE: 0,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;

export const COMPACT_INDICES = [
  LM.NOSE,
  LM.LEFT_SHOULDER,
  LM.RIGHT_SHOULDER,
  LM.LEFT_ELBOW,
  LM.RIGHT_ELBOW,
  LM.LEFT_HIP,
  LM.RIGHT_HIP,
  LM.LEFT_KNEE,
  LM.RIGHT_KNEE,
  LM.LEFT_ANKLE,
  LM.RIGHT_ANKLE,
] as const;

// Connections within the 12-point compact skeleton (index 11 is midHip)
export const COMPACT_BONES: [number, number][] = [
  [0, 1],
  [0, 2],
  [1, 2],
  [1, 3],
  [2, 4],
  [1, 5],
  [2, 6],
  [5, 6],
  [5, 7],
  [7, 9],
  [6, 8],
  [8, 10],
];

// Standard full BlazePose connections for live player viewport
export const POSE_BONES: [number, number][] = [
  [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER],
  [LM.LEFT_SHOULDER, LM.LEFT_ELBOW],
  [LM.LEFT_ELBOW, LM.LEFT_WRIST],
  [LM.RIGHT_SHOULDER, LM.RIGHT_ELBOW],
  [LM.RIGHT_ELBOW, LM.RIGHT_WRIST],
  [LM.LEFT_SHOULDER, LM.LEFT_HIP],
  [LM.RIGHT_SHOULDER, LM.RIGHT_HIP],
  [LM.LEFT_HIP, LM.RIGHT_HIP],
  [LM.LEFT_HIP, LM.LEFT_KNEE],
  [LM.LEFT_KNEE, LM.LEFT_ANKLE],
  [LM.RIGHT_HIP, LM.RIGHT_KNEE],
  [LM.RIGHT_KNEE, LM.RIGHT_ANKLE],
  [LM.NOSE, LM.LEFT_SHOULDER],
  [LM.NOSE, LM.RIGHT_SHOULDER],
];

export function angleBetween(
  a: NormalizedPoint,
  b: NormalizedPoint,
  c: NormalizedPoint
): number {
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const dot = bax * bcx + bay * bcy;
  const mag1 = Math.hypot(bax, bay);
  const mag2 = Math.hypot(bcx, bcy);
  if (mag1 < 1e-5 || mag2 < 1e-5) return 180;
  const cos = Math.max(-1, Math.min(1, dot / (mag1 * mag2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** Angle of segment from hip to shoulder relative to horizontal floor plane (0 = lying flat, 90 = upright). */
export function torsoHorizontalAngle(
  shoulder: NormalizedPoint,
  hip: NormalizedPoint
): number {
  const dx = Math.abs(shoulder.x - hip.x);
  const dy = hip.y - shoulder.y; // positive when shoulder is above hip
  return (Math.atan2(Math.max(dy, 0), Math.max(dx, 1e-4)) * 180) / Math.PI;
}

export function isVisible(p: NormalizedPoint | undefined, minVis = 0.42): boolean {
  if (!p) return false;
  return (p.visibility ?? 1) >= minVis;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function smoothValue(prev: number | null, next: number, alpha = 0.36): number {
  if (prev === null || !Number.isFinite(prev)) return next;
  return prev * (1 - alpha) + next * alpha;
}

export function quantizeCompactPose(landmarks: NormalizedPoint[]): CompactPosePacket {
  const out: number[] = [];
  for (const idx of COMPACT_INDICES) {
    const p = landmarks[idx];
    if (!p || !isVisible(p, 0.3)) {
      out.push(-1, -1);
    } else {
      out.push(
        clamp(Math.round(p.x * 1000), 0, 1000),
        clamp(Math.round(p.y * 1000), 0, 1000)
      );
    }
  }
  const lh = landmarks[LM.LEFT_HIP];
  const rh = landmarks[LM.RIGHT_HIP];
  if (lh && rh && isVisible(lh, 0.25) && isVisible(rh, 0.25)) {
    out.push(
      clamp(Math.round(((lh.x + rh.x) / 2) * 1000), 0, 1000),
      clamp(Math.round(((lh.y + rh.y) / 2) * 1000), 0, 1000)
    );
  } else {
    out.push(-1, -1);
  }
  return out;
}

export function dequantizeCompactPose(
  packet: CompactPosePacket
): (NormalizedPoint | null)[] {
  const pts: (NormalizedPoint | null)[] = [];
  for (let i = 0; i + 1 < packet.length; i += 2) {
    const qx = packet[i];
    const qy = packet[i + 1];
    if (qx < 0 || qy < 0) {
      pts.push(null);
    } else {
      pts.push({ x: qx / 1000, y: qy / 1000, visibility: 1 });
    }
  }
  return pts;
}

/**
 * Generates an articulated 33-landmark pose performing a squat or sit-up.
 * Used for both Demo/Simulator mode and live AI Opponent animation mirror.
 * @param exercise "squat" | "situp"
 * @param depth 0 = rest/standing/flat, 1 = bottom squat / top crunch
 */
export function synthesizePose(
  exercise: "squat" | "situp",
  depth: number
): NormalizedPoint[] {
  const t = clamp(depth, 0, 1);
  const pts: NormalizedPoint[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    visibility: 0.05,
  }));

  if (exercise === "squat") {
    const hipY = 0.49 + t * 0.175;
    const kneeY = 0.675;
    const kneeSpread = 0.068 + t * 0.066;
    const ankleY = 0.87;
    const ankleSpread = 0.075;
    const shoulderY = 0.25 + t * 0.165;
    const shoulderSpread = 0.095;
    const headY = shoulderY - 0.095;
    const elbowY = shoulderY + 0.065 - t * 0.08;
    const wristY = elbowY + 0.055 - t * 0.095;

    pts[LM.NOSE] = { x: 0.5, y: headY, visibility: 0.99 };
    pts[LM.LEFT_SHOULDER] = { x: 0.5 - shoulderSpread, y: shoulderY, visibility: 0.99 };
    pts[LM.RIGHT_SHOULDER] = { x: 0.5 + shoulderSpread, y: shoulderY, visibility: 0.99 };
    pts[LM.LEFT_ELBOW] = { x: 0.5 - shoulderSpread - 0.05 + t * 0.04, y: elbowY, visibility: 0.99 };
    pts[LM.RIGHT_ELBOW] = { x: 0.5 + shoulderSpread + 0.05 - t * 0.04, y: elbowY, visibility: 0.99 };
    pts[LM.LEFT_WRIST] = { x: 0.5 - shoulderSpread - 0.03 + t * 0.08, y: wristY, visibility: 0.99 };
    pts[LM.RIGHT_WRIST] = { x: 0.5 + shoulderSpread + 0.03 - t * 0.08, y: wristY, visibility: 0.99 };
    pts[LM.LEFT_HIP] = { x: 0.5 - 0.058, y: hipY, visibility: 0.99 };
    pts[LM.RIGHT_HIP] = { x: 0.5 + 0.058, y: hipY, visibility: 0.99 };
    pts[LM.LEFT_KNEE] = { x: 0.5 - kneeSpread, y: kneeY, visibility: 0.99 };
    pts[LM.RIGHT_KNEE] = { x: 0.5 + kneeSpread, y: kneeY, visibility: 0.99 };
    pts[LM.LEFT_ANKLE] = { x: 0.5 - ankleSpread, y: ankleY, visibility: 0.99 };
    pts[LM.RIGHT_ANKLE] = { x: 0.5 + ankleSpread, y: ankleY, visibility: 0.99 };
  } else {
    // Side-profile sit-up: lying facing right, knees bent
    const hipX = 0.49;
    const hipY = 0.72;
    const torsoLen = 0.29;
    // Angle from flat (6 deg) up to full crunch (82 deg)
    const theta = ((6 + t * 76) * Math.PI) / 180;
    const shoulderX = hipX - Math.cos(theta) * torsoLen;
    const shoulderY = hipY - Math.sin(theta) * torsoLen;
    const headX = shoulderX - Math.cos(theta + 0.28) * 0.09;
    const headY = shoulderY - Math.sin(theta + 0.28) * 0.09;
    const kneeX = hipX + 0.18;
    const kneeY = hipY - 0.16;
    const ankleX = hipX + 0.31;
    const ankleY = hipY + 0.01;
    const elbowX = shoulderX + 0.065;
    const elbowY = shoulderY - 0.055;
    const wristX = headX + 0.04;
    const wristY = headY + 0.015;

    pts[LM.NOSE] = { x: headX, y: headY, visibility: 0.99 };
    pts[LM.LEFT_SHOULDER] = { x: shoulderX, y: shoulderY, visibility: 0.99 };
    pts[LM.RIGHT_SHOULDER] = { x: shoulderX, y: shoulderY + 0.01, visibility: 0.9 };
    pts[LM.LEFT_ELBOW] = { x: elbowX, y: elbowY, visibility: 0.99 };
    pts[LM.RIGHT_ELBOW] = { x: elbowX + 0.01, y: elbowY + 0.01, visibility: 0.9 };
    pts[LM.LEFT_WRIST] = { x: wristX, y: wristY, visibility: 0.99 };
    pts[LM.RIGHT_WRIST] = { x: wristX, y: wristY + 0.01, visibility: 0.9 };
    pts[LM.LEFT_HIP] = { x: hipX, y: hipY, visibility: 0.99 };
    pts[LM.RIGHT_HIP] = { x: hipX, y: hipY + 0.01, visibility: 0.9 };
    pts[LM.LEFT_KNEE] = { x: kneeX, y: kneeY, visibility: 0.99 };
    pts[LM.RIGHT_KNEE] = { x: kneeX + 0.01, y: kneeY + 0.01, visibility: 0.9 };
    pts[LM.LEFT_ANKLE] = { x: ankleX, y: ankleY, visibility: 0.99 };
    pts[LM.RIGHT_ANKLE] = { x: ankleX, y: ankleY + 0.01, visibility: 0.9 };
  }

  return pts;
}
