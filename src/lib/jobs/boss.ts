import { PgBoss, type ConstructorOptions } from "pg-boss";

/**
 * The pg-boss queue, one per process, on the same PostgreSQL as everything else (schema "pgboss").
 * Its tables come from the migrations in drizzle/ (scripts/pgboss-sql.mjs), never from pg-boss itself: migrate is off,
 * and start() only checks that the installed version matches.
 *
 * The site only adds jobs, so its instance does no upkeep. The worker's does the upkeep: retries, expiry, the
 * schedule for the clean-up.
 */
const g = globalThis as unknown as { talkBoss?: Promise<PgBoss> };

export function bossOptions(role: "site" | "worker"): ConstructorOptions {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set. See .env.example.");
  const site = role === "site";
  return {
    connectionString,
    schema: "pgboss",
    application_name: `talk-${role}`,
    max: site ? 2 : 4,
    migrate: false,
    createSchema: false,
    supervise: !site,
    schedule: !site,
    // Expiry and missed heartbeats (a dead worker) are checked on the monitor pass: every 20 seconds, so a job whose
    // worker died is back on the queue within about a minute (30 s heartbeat + up to 20 s + the retry pause).
    superviseIntervalSeconds: 10,
    monitorIntervalSeconds: 20,
  };
}

/** The site's instance: started on first use, kept across dev reloads. */
export function siteBoss(): Promise<PgBoss> {
  g.talkBoss ??= (async () => {
    const boss = new PgBoss(bossOptions("site"));
    boss.on("error", (err) => console.error("Job queue error:", err));
    await boss.start();
    return boss;
  })().catch((err) => {
    g.talkBoss = undefined;
    throw err;
  });
  return g.talkBoss;
}

/** Stops the site's instance (tests). */
export async function stopSiteBoss() {
  const current = g.talkBoss;
  g.talkBoss = undefined;
  await (await current?.catch(() => null))?.stop({ graceful: false, close: true });
}
