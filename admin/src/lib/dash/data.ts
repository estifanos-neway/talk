/**
 * Raw rows for the admin dashboard, read from Talk's PostgreSQL database (see db.ts) and grouped per person here.
 * Pure functions, so they're tested without a database. Nothing here writes.
 */

export interface SessionRow {
  id: string;
  at: string;
  source: string;
  topic: string | null;
  status: string;
  error: string | null;
  durationSec: number | null;
  /** Average of the recording's skill scores (0-100), when analysed. */
  score: number | null;
  transcript: string | null;
  summary: string | null;
}

export interface UsageRow {
  at: string;
  activity: string;
  service: string;
  purpose: string | null;
  cost: number;
  seconds: number;
  /** What the call used: seconds of audio, characters, or tokens (input/output/cached). */
  units: Record<string, number>;
  sessionId: string | null;
}

export interface AttemptRow {
  at: string;
  chapterId: string;
  stepIndex: number;
  kept: boolean;
  seconds: number;
  score: number | null;
}

/** One analysis job from the background worker (analysis_jobs): when it was queued, started and finished. */
export interface JobRow {
  id: string;
  kind: string;
  queue: string;
  sessionId: string | null;
  status: string;
  audioSec: number;
  attempts: number;
  /** The learner-facing reason it failed. */
  error: string | null;
  /** The technical error behind a failure or retry. */
  detail: string | null;
  queuedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

/** One sign-in attempt (sign_in_events). The account is null when no account matched. */
export interface SignInRow {
  at: string;
  userId: string | null;
  /** password, google, desktop, sign-up, reset. */
  method: string;
  /** ok, failed, blocked, unverified. */
  outcome: string;
  ip: string | null;
}

/** A browser or phone signed in to the account (auth_session). */
export interface DeviceRow {
  userAgent: string | null;
  ip: string | null;
  firstAt: string;
  lastAt: string;
  /** Still signed in (the session hasn't expired). */
  active: boolean;
}

/** A payment through Stripe (the site's `payments` table). Amounts in cents. */
export interface PaymentRow {
  at: string;
  /** "pro" or "top-up". */
  kind: string;
  /** "paid", "failed", "refunded" or "partly-refunded". */
  status: string;
  amount: number;
  refunded: number;
  currency: string;
  /** False for Stripe test mode. */
  livemode: boolean;
}

/** What the person pays for (the site's `billing_plan`): Pro counts while `proUntil` is in the future. */
export interface BillingRow {
  plan: string;
  proUntil: string | null;
  /** Stripe's subscription status: active, past_due, canceled... */
  status: string | null;
  cancelAtPeriodEnd: boolean;
}

/** The labelled link someone came through before they started (the site's `signup_sources`). */
export interface SourceRow {
  source: string;
  medium: string | null;
  campaign: string | null;
  /** The single post, video or ad. */
  content: string | null;
}

/** owner: Estifanos (the built-in user or TALK_OWNER_EMAIL); member: a signed-up account; guest: no account yet. */
export type Role = "owner" | "member" | "guest";

export interface AccountData {
  id: string;
  /** The email, or "Guest abc123" for someone without an account. */
  email: string;
  role: Role;
  /** When the account was made; null for the built-in owner from before accounts. */
  joinedAt: string | null;
  emailVerified: boolean;
  sessions: SessionRow[];
  usage: UsageRow[];
  attempts: AttemptRow[];
  drills: { at: string; score: number }[];
  steps: { at: string; chapterId: string; stepIndex: number }[];
  lessonsDone: { at: string }[];
  moments: { at: string }[];
  /** Kept for old data; the desktop app now checks in through its key (desktopKeys.lastUsedAt). */
  desktopLastSeen: string | null;
  desktopKeys: { label: string; createdAt: string; lastUsedAt: string | null }[];
  goals: string[];
  path: { title: string; state: string; steps: number; done: number }[];
  jobs: JobRow[];
  signIns: SignInRow[];
  devices: DeviceRow[];
  /** Roughly how much room this person's rows take in the database. */
  dbBytes: number;
  /** Their plan and payments (Stripe). Missing on older databases. */
  billing?: BillingRow | null;
  payments?: PaymentRow[];
  /** Null when they came on their own (no labelled link). */
  cameFrom?: SourceRow | null;
}

/** The rows as the database gives them, one list per table, each tagged with its user id. */
export interface RawRows {
  users: { id: string; email: string; createdAt: string; isAnonymous: boolean; emailVerified: boolean }[];
  sessions: (Omit<SessionRow, "score"> & { userId: string; skills: Record<string, number | null> | null })[];
  usage: (UsageRow & { userId: string | null })[];
  attempts: (AttemptRow & { userId: string })[];
  drills: { userId: string; at: string; score: number }[];
  steps: { userId: string; at: string; chapterId: string; stepIndex: number }[];
  lessonsDone: { userId: string; at: string }[];
  moments: { userId: string; at: string }[];
  appState: { userId: string; key: string; value: string }[];
  /** The newest plan of each user. */
  plans: { userId: string; plan: unknown }[];
  desktopKeys: { userId: string; label: string; createdAt: string; lastUsedAt: string | null }[];
  jobs: (JobRow & { userId: string })[];
  signIns: SignInRow[];
  devices: (DeviceRow & { userId: string })[];
  bytes: { userId: string; bytes: number }[];
  billing: (BillingRow & { userId: string })[];
  payments: (PaymentRow & { userId: string })[];
  sources: (SourceRow & { userId: string })[];
}

/**
 * Leaves test accounts (`user.is_test`: release proofs, load tests) and everything they did out of the rows, so every
 * number on the dashboard counts real people only. Rows with no user (a failed sign-in, a guest's spending) stay.
 */
export function withoutTestAccounts(raw: RawRows, testIds: Set<string>): RawRows {
  if (testIds.size === 0) return raw;
  const keep = <T extends { userId: string | null }>(rows: T[]) => rows.filter((r) => r.userId === null || !testIds.has(r.userId));
  return {
    users: raw.users.filter((u) => !testIds.has(u.id)),
    sessions: keep(raw.sessions),
    usage: keep(raw.usage),
    attempts: keep(raw.attempts),
    drills: keep(raw.drills),
    steps: keep(raw.steps),
    lessonsDone: keep(raw.lessonsDone),
    moments: keep(raw.moments),
    appState: keep(raw.appState),
    plans: keep(raw.plans),
    desktopKeys: keep(raw.desktopKeys),
    jobs: keep(raw.jobs),
    signIns: keep(raw.signIns),
    devices: keep(raw.devices),
    bytes: keep(raw.bytes),
    billing: keep(raw.billing),
    payments: keep(raw.payments),
    sources: keep(raw.sources),
  };
}

export const emptyRaw = (): RawRows => ({
  users: [],
  sessions: [],
  usage: [],
  attempts: [],
  drills: [],
  steps: [],
  lessonsDone: [],
  moments: [],
  appState: [],
  plans: [],
  desktopKeys: [],
  jobs: [],
  signIns: [],
  devices: [],
  bytes: [],
  billing: [],
  payments: [],
  sources: [],
});

/** The id of the built-in user that holds the data from before accounts (src/lib/user.ts in the site). */
export const BUILT_IN_USER_ID = "owner";

function json<T>(s: unknown, fallback: T): T {
  if (s === null || s === undefined || s === "") return fallback;
  if (typeof s !== "string") return s as T;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

export function meanScore(skills: Record<string, number | null> | null | undefined): number | null {
  const v = Object.values(skills ?? {}).filter((x): x is number => typeof x === "number");
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}

function byUser<T extends { userId: string | null }>(rows: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    if (!r.userId) continue;
    const list = m.get(r.userId);
    if (list) list.push(r);
    else m.set(r.userId, [r]);
  }
  return m;
}

function strip<T extends { userId: unknown }>(rows: T[] | undefined): Omit<T, "userId">[] {
  return (rows ?? []).map(({ userId: _drop, ...rest }) => {
    void _drop;
    return rest;
  });
}

export function roleOf(u: { id: string; email: string; isAnonymous: boolean }, ownerEmail: string | null): Role {
  if (u.id === BUILT_IN_USER_ID) return "owner";
  if (ownerEmail && u.email.toLowerCase() === ownerEmail.toLowerCase()) return "owner";
  return u.isAnonymous ? "guest" : "member";
}

export interface Built {
  accounts: AccountData[];
  /** Every sign-in attempt, including ones that matched no account. */
  signIns: SignInRow[];
  /** Paid calls of accounts that have since been deleted: they still count towards spending. */
  unattributedUsage: UsageRow[];
}

/** Groups the raw rows into one record per person. */
export function buildAccounts(raw: RawRows, opts: { ownerEmail?: string | null } = {}): Built {
  const ownerEmail = opts.ownerEmail?.trim() || null;
  const sessions = byUser(raw.sessions);
  const usage = byUser(raw.usage);
  const attempts = byUser(raw.attempts);
  const drills = byUser(raw.drills);
  const steps = byUser(raw.steps);
  const lessons = byUser(raw.lessonsDone);
  const moments = byUser(raw.moments);
  const state = byUser(raw.appState);
  const plans = new Map(raw.plans.map((p) => [p.userId, p.plan]));
  const keys = byUser(raw.desktopKeys);
  const jobs = byUser(raw.jobs);
  const signIns = byUser(raw.signIns);
  const devices = byUser(raw.devices);
  const bytes = new Map(raw.bytes.map((b) => [b.userId, b.bytes]));
  const billing = new Map((raw.billing ?? []).map(({ userId, ...b }) => [userId, b]));
  const payments = byUser(raw.payments ?? []);
  const sources = new Map((raw.sources ?? []).map(({ userId, ...s }) => [userId, s]));

  const accounts = raw.users.map((u): AccountData => {
    const role = roleOf(u, ownerEmail);
    const appState = (key: string) => state.get(u.id)?.find((s) => s.key === key)?.value ?? null;
    const prefs = json<{ goals?: { text?: string }[] }>(appState("curriculum_preferences"), {});
    const userSteps = strip(steps.get(u.id));
    const doneByChapter = new Map<string, number>();
    for (const s of userSteps) doneByChapter.set(s.chapterId, (doneByChapter.get(s.chapterId) ?? 0) + 1);
    const chapters = json<{ chapters?: { id: string; title?: string; skill: string; state: string; steps?: unknown[] }[] }>(plans.get(u.id), {}).chapters ?? [];
    return {
      id: u.id,
      email: u.isAnonymous ? `Guest ${u.id.slice(0, 6)}` : u.id === BUILT_IN_USER_ID ? "You (before accounts)" : u.email,
      role,
      joinedAt: u.id === BUILT_IN_USER_ID ? null : u.createdAt,
      emailVerified: u.emailVerified,
      sessions: (sessions.get(u.id) ?? []).map(({ userId: _u, skills, ...s }) => {
        void _u;
        return { ...s, score: meanScore(skills) };
      }),
      usage: strip(usage.get(u.id)),
      attempts: strip(attempts.get(u.id)),
      drills: strip(drills.get(u.id)),
      steps: userSteps,
      lessonsDone: strip(lessons.get(u.id)),
      moments: strip(moments.get(u.id)),
      desktopLastSeen: appState("desktop_last_seen"),
      desktopKeys: strip(keys.get(u.id)),
      goals: (prefs.goals ?? []).map((g) => g.text ?? "").filter(Boolean),
      path: chapters
        .filter((c) => c.state !== "set_aside")
        .map((c) => ({ title: c.title ?? c.skill, state: c.state, steps: c.steps?.length ?? 0, done: doneByChapter.get(c.id) ?? 0 })),
      jobs: strip(jobs.get(u.id)),
      signIns: signIns.get(u.id) ?? [],
      devices: strip(devices.get(u.id)),
      dbBytes: bytes.get(u.id) ?? 0,
      billing: billing.get(u.id) ?? null,
      payments: strip(payments.get(u.id)),
      cameFrom: sources.get(u.id) ?? null,
    };
  });

  return {
    accounts,
    signIns: raw.signIns,
    unattributedUsage: strip(raw.usage.filter((r) => r.userId === null)),
  };
}

/** A stand-in account that carries the paid calls of deleted accounts, so spending totals stay right. */
export function deletedAccounts(usage: UsageRow[]): AccountData | null {
  if (!usage.length) return null;
  return {
    id: "(deleted)",
    email: "Deleted accounts",
    role: "member",
    joinedAt: null,
    emailVerified: false,
    sessions: [],
    usage,
    attempts: [],
    drills: [],
    steps: [],
    lessonsDone: [],
    moments: [],
    desktopLastSeen: null,
    desktopKeys: [],
    goals: [],
    path: [],
    jobs: [],
    signIns: [],
    devices: [],
    dbBytes: 0,
  };
}

/** "Chrome on macOS", "Safari on iPhone", "Talk desktop app"... from a browser's user agent. */
export function deviceName(ua: string | null): string {
  if (!ua) return "Unknown device";
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /Windows/.test(ua)
            ? "Windows"
            : /Linux/.test(ua)
              ? "Linux"
              : null;
  const app = /Electron|Talk\//.test(ua)
    ? "Talk desktop app"
    : /Edg\//.test(ua)
      ? "Edge"
      : /OPR\//.test(ua)
        ? "Opera"
        : /Firefox\//.test(ua)
          ? "Firefox"
          : /Chrome\/|CriOS\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : null;
  if (!app && !os) return ua.slice(0, 40);
  return [app ?? "Browser", os].filter(Boolean).join(" on ");
}

/** Seconds a job waited in the queue and how long the analysis took, when known. */
export function jobTimes(j: JobRow): { waitSec: number | null; runSec: number | null } {
  const q = new Date(j.queuedAt).getTime();
  const s = j.startedAt ? new Date(j.startedAt).getTime() : null;
  const f = j.finishedAt ? new Date(j.finishedAt).getTime() : null;
  return { waitSec: s !== null ? Math.max(0, (s - q) / 1000) : null, runSec: s !== null && f !== null ? Math.max(0, (f - s) / 1000) : null };
}
