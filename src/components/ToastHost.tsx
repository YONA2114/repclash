"use client";

import { AlertTriangle, CheckCircle2, Info, Sparkles, X } from "lucide-react";
import { usePlayer } from "@/components/PlayerProvider";

const TONE_STYLES = {
  volt: "border-[#C8FF00]/45 bg-[#111114]/95 text-[#C8FF00]",
  cyan: "border-[#00D8FF]/45 bg-[#111114]/95 text-[#00D8FF]",
  coral: "border-[#FF5A36]/45 bg-[#111114]/95 text-[#FF5A36]",
  gold: "border-[#FACC15]/45 bg-[#111114]/95 text-[#FACC15]",
};

const TONE_ICONS = {
  volt: CheckCircle2,
  cyan: Info,
  coral: AlertTriangle,
  gold: Sparkles,
};

export function ToastHost() {
  const { toasts, dismissToast } = usePlayer();
  if (toasts.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-20 md:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-xs w-[calc(100vw-2rem)]"
    >
      {toasts.map((t) => {
        const Icon = TONE_ICONS[t.tone];
        return (
          <div
            key={t.id}
            className={`pointer-events-auto animate-slide-up flex items-start justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 shadow-2xl backdrop-blur-lg ${TONE_STYLES[t.tone]}`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <Icon className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white leading-tight">
                  {t.title}
                </p>
                {t.subtitle && (
                  <p className="text-xs text-zinc-400 mt-0.5 leading-snug">{t.subtitle}</p>
                )}
                {t.action && (
                  <button
                    type="button"
                    onClick={() => {
                      t.action?.onClick();
                      dismissToast(t.id);
                    }}
                    className="mt-1.5 inline-flex items-center rounded-md border border-current/40 bg-current/10 px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider hover:bg-current/20 transition"
                  >
                    {t.action.label}
                  </button>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-zinc-500 hover:text-white transition shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
