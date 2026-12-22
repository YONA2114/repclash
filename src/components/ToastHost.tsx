"use client";

import { Sparkles, X } from "lucide-react";
import { usePlayer } from "@/components/PlayerProvider";

const TONE_STYLES = {
  volt: "border-[#C8FF00]/40 bg-[#111114]/95 text-[#C8FF00]",
  cyan: "border-[#00D8FF]/40 bg-[#111114]/95 text-[#00D8FF]",
  coral: "border-[#FF5A36]/40 bg-[#111114]/95 text-[#FF5A36]",
  gold: "border-[#FACC15]/40 bg-[#111114]/95 text-[#FACC15]",
};

export function ToastHost() {
  const { toasts, dismissToast } = usePlayer();
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-20 md:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-xs w-full">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto animate-slide-up flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 shadow-2xl backdrop-blur-lg ${TONE_STYLES[t.tone]}`}
        >
          <div className="flex items-start gap-2.5">
            <Sparkles className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-white leading-tight">
                {t.title}
              </p>
              {t.subtitle && (
                <p className="text-xs text-zinc-400 mt-0.5">{t.subtitle}</p>
              )}
            </div>
          </div>
          <button
            onClick={() => dismissToast(t.id)}
            className="text-zinc-500 hover:text-white transition"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
