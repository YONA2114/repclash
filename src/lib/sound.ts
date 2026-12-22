let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = "triangle",
  gainPeak = 0.12,
  delay = 0,
  slideTo?: number
) {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // ignore WebView / autoplay audio errors
  }
}

export const sfx = {
  rep(enabled: boolean, perfect: boolean, combo: number) {
    if (!enabled) return;
    const base = perfect ? 560 : 440;
    const boost = Math.min(260, combo * 24);
    playTone(base + boost, 0.11, "triangle", perfect ? 0.14 : 0.1, 0, base + boost + 180);
    if (perfect) {
      playTone(880 + boost * 0.8, 0.16, "sine", 0.09, 0.06);
    }
  },
  switchCue(enabled: boolean) {
    if (!enabled) return;
    playTone(523.25, 0.12, "square", 0.07, 0);
    playTone(783.99, 0.18, "triangle", 0.11, 0.11);
  },
  countdown(enabled: boolean, go: boolean) {
    if (!enabled) return;
    if (go) {
      playTone(587.33, 0.14, "sawtooth", 0.08, 0);
      playTone(880, 0.34, "triangle", 0.15, 0.04);
    } else {
      playTone(440, 0.14, "sine", 0.1, 0);
    }
  },
  victory(enabled: boolean) {
    if (!enabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => playTone(f, 0.28, "triangle", 0.12, i * 0.09));
  },
  defeat(enabled: boolean) {
    if (!enabled) return;
    playTone(320, 0.2, "sawtooth", 0.06, 0, 220);
    playTone(210, 0.35, "triangle", 0.08, 0.16, 150);
  },
  draw(enabled: boolean) {
    if (!enabled) return;
    playTone(440, 0.18, "triangle", 0.09, 0);
    playTone(440, 0.28, "sine", 0.1, 0.16);
    playTone(554.37, 0.28, "sine", 0.08, 0.16);
  },
  claim(enabled: boolean) {
    if (!enabled) return;
    playTone(698.46, 0.1, "sine", 0.11, 0);
    playTone(1046.5, 0.22, "triangle", 0.13, 0.07);
  },
  matchFound(enabled: boolean) {
    if (!enabled) return;
    playTone(440, 0.1, "triangle", 0.1, 0);
    playTone(659.25, 0.12, "triangle", 0.11, 0.08);
    playTone(880, 0.22, "sine", 0.12, 0.16);
  },
};
