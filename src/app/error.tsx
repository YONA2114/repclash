"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { reportClientError } from "@/lib/monitoring/errors";

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportClientError({
      message: error.message || "Unhandled route error",
      stack: error.stack,
      digest: error.digest,
      source: "next.error-boundary",
    });
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center space-y-4">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#FF5A36]/40 bg-[#FF5A36]/15 text-[#FF5A36]">
        <AlertTriangle className="h-7 w-7" />
      </div>
      <h1 className="font-display text-4xl font-extrabold uppercase tracking-wide text-white">
        Something Broke
      </h1>
      <p className="text-sm text-zinc-400">
        This error has been logged automatically. You can retry the view or head back to the Hub.
      </p>
      {error.digest && (
        <div className="rounded-lg border border-white/10 bg-[#111114] px-3 py-1 font-mono text-[11px] text-zinc-500">
          Ref: {error.digest}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-2 rounded-xl bg-[#C8FF00] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] transition"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Try Again
        </button>
        <Link
          href="/"
          className="rounded-xl border border-white/15 bg-white/[0.05] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/[0.1] transition"
        >
          Back To Hub
        </Link>
      </div>
    </div>
  );
}
