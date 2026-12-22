"use client";

import { useEffect, useState } from "react";
import { Download, Smartphone, X } from "lucide-react";

const DIRECT_APK_URL =
  "https://github.com/YONA2114/repclash-android/releases/latest/download/REPCLASH.apk";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallAppPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  if (dismissed) return null;

  return (
    <div className="rounded-2xl border border-[#00D8FF]/30 bg-[#00D8FF]/[0.06] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#00D8FF]/20 text-[#00D8FF]">
          <Smartphone className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white">
            Get REPCLASH on Android
          </div>
          <p className="text-xs text-zinc-400">
            Download the APK directly or install straight from your browser.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <a
          href={DIRECT_APK_URL}
          download="REPCLASH.apk"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] transition"
        >
          <Download className="h-3.5 w-3.5" />
          Download APK
        </a>
        {deferred && (
          <button
            type="button"
            onClick={async () => {
              await deferred.prompt();
              await deferred.userChoice;
              setDeferred(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#09090B] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-[#00D8FF]/50 hover:text-white transition"
          >
            Install PWA
          </button>
        )}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss install banner"
          className="rounded-lg p-1.5 text-zinc-500 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
