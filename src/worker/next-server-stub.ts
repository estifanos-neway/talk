/**
 * Stands in for "next/server" in the worker bundle (scripts/build-worker.mjs). Shared modules await connection() so
 * Next.js treats their pages as dynamic; outside Next there's no request, so it does nothing. Only `connection` is
 * provided on purpose: if worker code ever imports anything else from next/server, the build fails instead of the
 * worker breaking at runtime.
 */
export async function connection(): Promise<void> {}
