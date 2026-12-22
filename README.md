# REPCLASH — AI Motion Fitness Battle Arena

Real-time browser-based fitness battle game powered by on-device **MediaPipe Pose Landmarker**. Track squats and sit-ups live from your webcam (zero video uploaded — skeleton coordinates only), matchmake against other players across multiple categories and modes, and crush daily challenges for XP, RepCoins, streaks, and cosmetic unlocks.

## Features

- **Live AI Body Movement Tracking** (`@mediapipe/tasks-vision`)
  - **Squats**: Hip–knee–ankle angle tracking with hysteresis, depth bar, anti-bounce debounce, and `PERFECT` / `GOOD` / `SHALLOW` form scoring.
  - **Sit-Ups**: Side-profile shoulder–hip–knee angle & torso horizontal inclination tracking.
  - **Calibration presets**: `Strict`, `Standard`, and `Accessible`.
  - **Motion Simulator fallback**: Playable without a webcam via `Space` / `Hold Rep` / `Auto Pace`, running through the exact same rep-counting angle engine.
- **Online Matchmaking & Private Rooms**
  - Public matchmaking queue that pairs live players into shared battle rooms.
  - Private 6-character room codes with shareable invite links (`/arena?room=CODE`).
  - Live quantized **12-joint opponent skeleton mirror** (no raw video transmitted).
  - Optional instant **AI Challenger** (`Rookie`, `Athlete`, `Apex`) when no opponent is waiting.
  - Optional **Upstash Redis** backend (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`) with automatic zero-config in-memory fallback for single-region Vercel Fluid Compute (`bom1`).
- **Categories & Modes**
  - **Categories**: Lower Body (Squats), Core (Sit-Ups), Hybrid (Iron Circuit: alternating 10-rep blocks), Mixed (Total Reps with switch combo bonuses).
  - **Modes**: 60s Blitz, Target Race, Endurance Clash, Ranked Duel (90s ELO), Private Room, plus Solo AI Form Lab (`/train`).
- **Daily Challenges, Streaks & Rewards Vault**
  - Deterministic date-seeded daily quests, Daily Grand Bounty, and weekly milestones with live midnight reset countdown.
  - 7-day streak reward calendar track.
  - Earn **XP**, **Levels**, **RepCoins (RC)**, **ELO Tiers** (`Bronze` → `Apex`), and **Achievement Badges**.
  - Spend RepCoins in the **Rewards Vault** to unlock live camera skeleton glow themes and arena titles.
- **Synthesized Web Audio SFX** (reps, combos, hybrid switch cue, countdown, victory/defeat, claim chimes) with mute toggle.

## Tech Stack

- **Framework**: Next.js 16 (App Router), React 19, TypeScript
- **Styling**: Tailwind CSS v4
- **Computer Vision**: `@mediapipe/tasks-vision` (Pose Landmarker Lite, client-side WebGL/CPU)
- **Icons & FX**: `lucide-react`, `canvas-confetti`
- **Backend Store**: `@upstash/redis` (optional) with Fluid Compute in-memory fallback

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Optional Multi-Region Redis Setup (Vercel)

For persistent cross-instance/multi-region matchmaking and leaderboard storage, attach an **Upstash Redis** store via the Vercel Marketplace (`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`). When omitted, REPCLASH automatically falls back to its single-region (`bom1`) Fluid Compute in-memory store.

## Privacy

Webcam frames are processed **100% locally in your browser**. Only anonymized numerical rep stats and quantized 12-joint pose coordinates are synced during live multiplayer battles.
