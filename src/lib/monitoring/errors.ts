export interface ClientErrorReport {
  message: string;
  source?: string;
  stack?: string;
  route?: string;
  digest?: string;
  severity?: "error" | "warning";
}

export function reportClientError(report: ClientErrorReport): void {
  if (typeof window === "undefined") return;
  try {
    const body = JSON.stringify({
      message: (report.message || "Unknown error").slice(0, 400),
      source: (report.source || "client").slice(0, 80),
      stack: report.stack?.slice(0, 1200),
      route: (report.route || window.location.pathname).slice(0, 120),
      digest: report.digest?.slice(0, 64),
      severity: report.severity ?? "error",
      userAgent: navigator.userAgent.slice(0, 180),
    });

    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon("/api/telemetry/error", blob);
      return;
    }

    void fetch("/api/telemetry/error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // never let error reporting throw recursively
  }
}
