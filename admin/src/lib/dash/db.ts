import "server-only";
import postgres from "postgres";
import { emptyRaw, withoutTestAccounts, type RawRows } from "./data";

/**
 * The dashboard's only door to Talk's data: PostgreSQL, read-only.
 *
 * - ADMIN_DATABASE_URL (preferred) or DATABASE_URL. On the server this is a login with only `pg_read_all_data`
 *   (see README.md), so it can't change anything even by mistake.
 * - Every connection also starts with `default_transaction_read_only=on`, so a write fails even with a stronger login.
 * - The dashboard shares no code with the site: these queries name the site's tables directly, and a table the site
 *   hasn't created yet reads as empty.
 */

type Sql = ReturnType<typeof postgres>;
const globalForDb = globalThis as unknown as { talkAdminSql?: Sql; talkAdminUrl?: string };

export function databaseUrl(): string | null {
  return process.env.ADMIN_DATABASE_URL || process.env.DATABASE_URL || null;
}

export function db(): Sql | null {
  const url = databaseUrl();
  if (!url) return null;
  if (globalForDb.talkAdminSql && globalForDb.talkAdminUrl === url) return globalForDb.talkAdminSql;
  const sql = postgres(url, {
    max: 3,
    idle_timeout: 30,
    connect_timeout: 10,
    prepare: false,
    onnotice: () => {},
    connection: {
      application_name: "talk-admin",
      default_transaction_read_only: true,
      statement_timeout: 20_000,
    },
  });
  globalForDb.talkAdminSql = sql;
  globalForDb.talkAdminUrl = url;
  return sql;
}

const iso = (d: Date | string | null | undefined): string | null => (d === null || d === undefined ? null : d instanceof Date ? d.toISOString() : new Date(d).toISOString());
const isoNN = (d: Date | string) => iso(d)!;
const num = (x: unknown) => (x === null || x === undefined ? null : Number(x));

/** Reads every table the dashboard uses. A missing table (an older database) reads as no rows. */
export async function readRaw(sql: Sql): Promise<RawRows> {
  const present = new Set(
    (await sql<{ name: string }[]>`select table_name as name from information_schema.tables where table_schema = current_schema()`).map((r) => r.name),
  );
  const has = (...tables: string[]) => tables.every((t) => present.has(t));
  const raw = emptyRaw();
  if (!has("user")) return raw;
  const hasAnon = (await sql`select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'user' and column_name = 'is_anonymous'`).length > 0;

  const hasTest = (await sql`select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'user' and column_name = 'is_test'`).length > 0;
  const hasBillingStatus = has("billing_plan") && (await sql`select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'billing_plan' and column_name = 'status'`).length > 0;

  const [users, sessions, usage, attempts, drills, steps, lessons, moments, appState, plans, keys, jobs, signIns, devices, bytes, billing, payments, sources] = await Promise.all([
    sql<{ id: string; email: string; created_at: Date; is_anonymous: boolean; email_verified: boolean; is_test: boolean }[]>`
      select id, email, created_at, email_verified, ${hasAnon ? sql`is_anonymous` : sql`false`} as is_anonymous,
        ${hasTest ? sql`is_test` : sql`false`} as is_test
      from "user" order by created_at`,
    has("sessions")
      ? sql`select user_id, id, created_at, source, topic, status, error, duration_sec,
              report -> 'skills' as skills,
              report -> 'pronunciation' ->> 'transcript' as transcript,
              case when jsonb_typeof(report -> 'coach' -> 'summary') = 'string' then report -> 'coach' ->> 'summary' end as summary
            from sessions order by created_at`
      : [],
    has("usage_events") ? sql`select user_id, at, activity, service, purpose, units, cost, session_id from usage_events order by at` : [],
    has("chapter_attempts") ? sql`select user_id, at, chapter_id, step_index, kept, seconds, score from chapter_attempts order by at` : [],
    has("drills") ? sql`select user_id, created_at as at, score from drills order by created_at` : [],
    has("step_progress") ? sql`select user_id, updated_at as at, chapter_id, step_index from step_progress order by updated_at` : [],
    has("lesson_progress") ? sql`select user_id, updated_at as at from lesson_progress where status = 'done'` : [],
    has("moment_practice") ? sql`select user_id, at from moment_practice` : [],
    has("app_state") ? sql`select user_id, key, value from app_state where key in ('curriculum_preferences', 'desktop_last_seen')` : [],
    has("plans") ? sql`select distinct on (user_id) user_id, plan from plans order by user_id, version desc` : [],
    has("desktop_keys") ? sql`select user_id, label, created_at, last_used_at from desktop_keys order by created_at` : [],
    has("analysis_jobs")
      ? sql`select user_id, id, kind, queue, session_id, status, audio_sec, attempts, error, detail, queued_at, started_at, finished_at
            from analysis_jobs order by queued_at`
      : [],
    has("sign_in_events") ? sql`select at, user_id, method, outcome, ip from sign_in_events order by at` : [],
    has("auth_session")
      ? sql`select user_id, user_agent, ip_address, min(created_at) as first_at, max(updated_at) as last_at, bool_or(expires_at > now()) as active
            from auth_session group by user_id, user_agent, ip_address`
      : [],
    sql.unsafe(
      [
        ["sessions", "user_id"],
        ["chapter_attempts", "user_id"],
        ["drills", "user_id"],
        ["observations", "user_id"],
        ["plans", "user_id"],
        ["chapter_content", "user_id"],
        ["step_progress", "user_id"],
      ]
        .filter(([t]) => has(t))
        .map(([t, c]) => `select ${c} as user_id, sum(pg_column_size(x.*))::bigint as bytes from "${t}" x group by ${c}`)
        .join(" union all ") || "select null::text as user_id, 0::bigint as bytes where false",
    ),
    has("billing_plan")
      ? hasBillingStatus
        ? sql`select user_id, plan, period_end, status, cancel_at_period_end from billing_plan`
        : sql`select user_id, plan, period_end, null as status, false as cancel_at_period_end from billing_plan`
      : [],
    has("payments") ? sql`select user_id, at, kind, status, amount, refunded, currency, livemode from payments order by at` : [],
    has("signup_sources") ? sql`select user_id, source, medium, campaign, content from signup_sources` : [],
  ]);

  raw.users = users.map((u) => ({ id: u.id, email: u.email, createdAt: isoNN(u.created_at), isAnonymous: !!u.is_anonymous, emailVerified: !!u.email_verified }));
  raw.sessions = sessions.map((r) => ({
    userId: r.user_id,
    id: r.id,
    at: isoNN(r.created_at),
    source: r.source,
    topic: r.topic,
    status: r.status,
    error: r.error,
    durationSec: num(r.duration_sec),
    skills: r.skills ?? null,
    transcript: r.transcript ?? null,
    summary: r.summary ?? null,
  }));
  raw.usage = usage.map((r) => {
    const units = (r.units ?? {}) as Record<string, number>;
    return {
      userId: r.user_id,
      at: isoNN(r.at),
      activity: r.activity,
      service: r.service,
      purpose: r.purpose,
      cost: Number(r.cost) || 0,
      seconds: Number(units.seconds) || 0,
      units,
      sessionId: r.session_id,
    };
  });
  raw.attempts = attempts.map((r) => ({ userId: r.user_id, at: isoNN(r.at), chapterId: r.chapter_id, stepIndex: r.step_index, kept: !!r.kept, seconds: Number(r.seconds) || 0, score: num(r.score) }));
  raw.drills = drills.map((r) => ({ userId: r.user_id, at: isoNN(r.at), score: Number(r.score) }));
  raw.steps = steps.map((r) => ({ userId: r.user_id, at: isoNN(r.at), chapterId: r.chapter_id, stepIndex: r.step_index }));
  raw.lessonsDone = lessons.map((r) => ({ userId: r.user_id, at: isoNN(r.at) }));
  raw.moments = moments.map((r) => ({ userId: r.user_id, at: isoNN(r.at) }));
  raw.appState = appState.map((r) => ({ userId: r.user_id, key: r.key, value: r.value }));
  raw.plans = plans.map((r) => ({ userId: r.user_id, plan: r.plan }));
  raw.desktopKeys = keys.map((r) => ({ userId: r.user_id, label: r.label, createdAt: isoNN(r.created_at), lastUsedAt: iso(r.last_used_at) }));
  raw.jobs = jobs.map((r) => ({
    userId: r.user_id,
    id: r.id,
    kind: r.kind,
    queue: r.queue,
    sessionId: r.session_id,
    status: r.status,
    audioSec: Number(r.audio_sec) || 0,
    attempts: Number(r.attempts) || 0,
    error: r.error,
    detail: r.detail,
    queuedAt: isoNN(r.queued_at),
    startedAt: iso(r.started_at),
    finishedAt: iso(r.finished_at),
  }));
  raw.signIns = signIns.map((r) => ({ at: isoNN(r.at), userId: r.user_id, method: r.method, outcome: r.outcome, ip: r.ip }));
  raw.devices = devices.map((r) => ({ userId: r.user_id, userAgent: r.user_agent, ip: r.ip_address, firstAt: isoNN(r.first_at), lastAt: isoNN(r.last_at), active: !!r.active }));
  const totals = new Map<string, number>();
  for (const r of bytes) if (r.user_id) totals.set(r.user_id, (totals.get(r.user_id) ?? 0) + Number(r.bytes));
  raw.billing = billing.map((r) => ({ userId: r.user_id, plan: r.plan, proUntil: r.plan === "pro" ? iso(r.period_end) : null, status: r.status ?? null, cancelAtPeriodEnd: !!r.cancel_at_period_end }));
  raw.payments = payments.map((r) => ({
    userId: r.user_id,
    at: isoNN(r.at),
    kind: r.kind,
    status: r.status,
    amount: Number(r.amount) || 0,
    refunded: Number(r.refunded) || 0,
    currency: r.currency,
    livemode: !!r.livemode,
  }));
  raw.sources = sources.map((r) => ({ userId: r.user_id, source: r.source, medium: r.medium, campaign: r.campaign, content: r.content }));
  raw.bytes = [...totals].map(([userId, b]) => ({ userId, bytes: b }));
  return withoutTestAccounts(raw, new Set(users.filter((u) => u.is_test).map((u) => u.id)));
}

export interface DatabaseInfo {
  bytes: number;
  startedAt: string | null;
  version: string;
}

/** The database's size and when PostgreSQL last started (its uptime). */
export async function databaseInfo(sql: Sql): Promise<DatabaseInfo> {
  const [r] = await sql<{ bytes: string; started: Date | null; version: string }[]>`
    select pg_database_size(current_database())::text as bytes, pg_postmaster_start_time() as started, current_setting('server_version') as version`;
  return { bytes: Number(r.bytes), startedAt: iso(r.started), version: r.version };
}

export interface SiteError {
  at: string;
  method: string | null;
  path: string | null;
  kind: string | null;
  message: string;
  digest: string | null;
}

/** Errors from the site's pages and API routes (table app_errors), newest first. Null when the table doesn't exist yet. */
export async function readSiteErrors(from: Date, to: Date, limit = 100): Promise<{ total: number; rows: SiteError[] } | null> {
  const sql = db();
  if (!sql) return null;
  const present = await sql`select 1 from information_schema.tables where table_schema = current_schema() and table_name = 'app_errors'`;
  if (present.length === 0) return null;
  const [count] = await sql<{ n: string }[]>`select count(*) as n from app_errors where at >= ${from} and at < ${to}`;
  const rows = await sql<{ at: Date; method: string | null; path: string | null; kind: string | null; message: string; digest: string | null }[]>`
    select at, method, path, kind, message, digest from app_errors where at >= ${from} and at < ${to} order by at desc limit ${limit}`;
  return { total: Number(count?.n ?? 0), rows: rows.map((r) => ({ ...r, at: isoNN(r.at) })) };
}
