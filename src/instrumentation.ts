/**
 * Runs once when a Next.js server starts. Starts the clean-up job that enforces the privacy policy's retention
 * numbers (src/lib/retention.ts); Node.js only, never in the Edge runtime.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // End-to-end test stacks only; refuses to start anywhere else (src/lib/standins/).
    const { startStandIns } = await import("./lib/standins");
    startStandIns();
    const { scheduleRetention } = await import("./lib/retention");
    scheduleRetention();
  }
}

/**
 * Every error in a page, API route or server action is also written to the app_errors table, which the admin
 * dashboard shows (Health, Errors). Next.js still logs it as before.
 */
export async function onRequestError(
  err: unknown,
  request: { path: string; method: string },
  context: { routerKind: string; routePath: string; routeType: string },
) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const e = err instanceof Error ? err : new Error(String(err));
  const { recordAppError } = await import("./lib/db");
  await recordAppError({
    method: request.method,
    path: request.path,
    kind: context.routeType,
    message: e.message || e.name,
    digest: (e as { digest?: string }).digest ?? null,
    stack: e.stack ?? null,
  });
}
