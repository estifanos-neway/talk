/**
 * Sends an error the browser caught (an error boundary) to /api/errors, so the admin dashboard lists it with the
 * server's own errors (app_errors, kind "client"). Best effort: reporting never throws and never retries.
 */
export function reportClientError(error: unknown, where: "page" | "global") {
  try {
    const e = error instanceof Error ? error : new Error(typeof error === "string" ? error : "Unknown error");
    const body = JSON.stringify({
      message: e.message || e.name,
      digest: (e as { digest?: string }).digest ?? null,
      stack: e.stack ?? null,
      path: window.location.pathname,
      where,
    });
    // keepalive: the report still goes if the learner reloads or leaves at once.
    void fetch("/api/errors", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {
    // Nothing to do: the error screen still shows.
  }
}
