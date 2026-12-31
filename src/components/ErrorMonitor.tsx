"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/monitoring/errors";
import { usePlayer } from "@/components/PlayerProvider";

export function ErrorMonitor() {
  const { flags } = usePlayer();
  const enabled = flags.clientErrorTracking;

  useEffect(() => {
    if (!enabled) return;

    const onError = (event: ErrorEvent) => {
      if (!event.message || event.message === "Script error.") return;
      reportClientError({
        message: event.message,
        stack: event.error instanceof Error ? event.error.stack : undefined,
        source: "window.onerror",
      });
    };

    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const msg =
        reason instanceof Error
          ? reason.message
          : typeof reason === "string"
            ? reason
            : "Unhandled promise rejection";
      reportClientError({
        message: msg,
        stack: reason instanceof Error ? reason.stack : undefined,
        source: "window.unhandledrejection",
      });
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, [enabled]);

  return null;
}
