/**
 * Server health for the uptime check, the server's health script and the admin dashboard.
 * Each check returns quickly and never throws; a failing check makes the page answer 503.
 * Threads that add a dependency (database, queue, store) add its check to CHECKS.
 */
export type CheckResult = { ok: boolean; ms: number; error?: string };
export type HealthCheck = () => Promise<void>;

const TIMEOUT_MS = 3000;

async function timed(check: HealthCheck): Promise<CheckResult> {
  const start = Date.now();
  try {
    await Promise.race([
      check(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timed out")), TIMEOUT_MS)),
    ]);
    return { ok: true, ms: Date.now() - start };
  } catch (e) {
    return { ok: false, ms: Date.now() - start, error: e instanceof Error ? e.message.slice(0, 200) : "failed" };
  }
}

/** The checks that run on every call. Keep each one cheap: the page is polled every minute. */
export const CHECKS: Record<string, HealthCheck> = {
  database: async () => {
    const { getDb } = await import("./db/client");
    const { sql } = await import("drizzle-orm");
    await getDb().execute(sql`select 1`);
  },
  // The audio store (Garage): a HEAD on a key that need not exist proves the store answers and the key is accepted.
  store: async () => {
    const { store } = await import("./storage");
    await store().head("health/ping");
  },
  // The job queue lives in PostgreSQL (schema pgboss). Fails when its tables are missing, or when work has waited
  // more than 15 minutes, which means no worker is taking jobs.
  queue: async () => {
    const { getDb } = await import("./db/client");
    const { sql } = await import("drizzle-orm");
    const res = await getDb().execute(
      sql`select count(*)::int as n from pgboss.job where state in ('created', 'retry') and start_after < now() - interval '15 minutes'`,
    );
    const rows = (Array.isArray(res) ? res : (res as { rows?: unknown[] }).rows ?? []) as { n: number }[];
    const stuck = Number(rows[0]?.n ?? 0);
    if (stuck > 0) throw new Error(`${stuck} job(s) waiting over 15 minutes`);
  },
};

export async function runHealthChecks(checks: Record<string, HealthCheck> = CHECKS) {
  const names = Object.keys(checks);
  const results = await Promise.all(names.map((n) => timed(checks[n])));
  const byName = Object.fromEntries(names.map((n, i) => [n, results[i]]));
  return { ok: results.every((r) => r.ok), checks: byName };
}
