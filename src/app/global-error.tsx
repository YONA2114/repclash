"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/monitoring/errors";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportClientError({
      message: error.message || "Unhandled global error",
      stack: error.stack,
      digest: error.digest,
      source: "next.global-error",
    });
  }, [error]);

  return (
    <html lang="en" className="dark">
      <body className="flex min-h-screen flex-col items-center justify-center bg-[#09090B] px-6 text-center text-[#F5F5F7] font-sans">
        <div className="max-w-md space-y-4">
          <h1 className="text-3xl font-extrabold uppercase tracking-wide text-[#FF5A36]">
            REPCLASH Hit An Error
          </h1>
          <p className="text-sm text-zinc-400">
            We logged the issue automatically. Reload to resume your session.
          </p>
          {error.digest && (
            <p className="font-mono text-xs text-zinc-500">Ref: {error.digest}</p>
          )}
          <button
            type="button"
            onClick={reset}
            className="rounded-xl bg-[#C8FF00] px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-[#09090B]"
          >
            Reload App
          </button>
        </div>
      </body>
    </html>
  );
}
