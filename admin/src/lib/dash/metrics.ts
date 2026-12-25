import { jobTimes, type AccountData, type SessionRow, type SignInRow } from "./data";
import { bucketIndex, localDay, localHourAndWeekday, type DateRange } from "./range";

/**
 * Every number on the admin dashboard, worked out from the raw rows of each account for the selected date range.
 * Pure functions, so they're easy to test. "Activity" means anything an account did that Talk stores (a recording, a
 * practice try, a finished step, a paid call made for them). Until visits are logged, that stands in for "opened the
 * app".
 */

const DAY = 86_400_000;
export const STUCK_AFTER_MIN = 15;
export const AZURE_FREE_MINUTES = 300;
export const QUIET_DAYS = [7, 14, 30] as const;

const t = (iso: string) => new Date(iso).getTime();

export function activityTimes(a: AccountData): number[] {
  return [
    ...a.sessions.map((s) => s.at),
    ...a.attempts.map((x) => x.at),
    ...a.drills.map((x) => x.at),
    ...a.steps.map((x) => x.at),
    ...a.moments.map((x) => x.at),
    ...a.lessonsDone.map((x) => x.at),
  ]
    .map(t)
    .filter((n) => !Number.isNaN(n))
    .sort((x, y) => x - y);
}

function lastBefore(times: number[], end: number): number | null {
  let last: number | null = null;
  for (const x of times) if (x < end) last = x;
  return last;
}

/** When the account started: its sign-up date, or its first activity for the owner from before accounts. */
export function joinedAt(a: AccountData): number | null {
  if (a.joinedAt) return t(a.joinedAt);
  const times = activityTimes(a);
  return times.length ? times[0] : null;
}

const isPractice = (s: SessionRow) => s.source === "practice";

/** Distinct accounts per bucket for which `test` finds a time in that bucket. */
function distinctPerBucket(accounts: AccountData[], range: DateRange, times: (a: AccountData) => number[]): number[] {
  const out = range.buckets.map(() => 0);
  for (const a of accounts) {
    const hit = new Set<number>();
    for (const x of times(a)) {
      const i = bucketIndex(range.buckets, x);
      if (i >= 0) hit.add(i);
    }
    for (const i of hit) out[i]++;
  }
  return out;
}

function countPerBucket(range: DateRange, times: number[], weight?: number[]): number[] {
  const out = range.buckets.map(() => 0);
  times.forEach((x, k) => {
    const i = bucketIndex(range.buckets, x);
    if (i >= 0) out[i] += weight ? weight[k] : 1;
  });
  return out;
}

const within = (range: DateRange) => (iso: string) => {
  const x = t(iso);
  return x >= range.from.getTime() && x < range.to.getTime();
};

export interface Stat {
  count: number;
  trend: number[];
}

// --- People ---------------------------------------------------------------------------------------

export interface PeopleStats {
  accountsTotal: number;
  /** Accounts made in the range (guests not counted). */
  signedUp: Stat;
  /** People who started as guests (no account) in the range. */
  guests: Stat;
  didSomething: Stat;
  practised: Stat;
  recordedMeeting: Stat;
  dictation: Stat;
  newPeople: number;
  returning: number;
  goneQuiet: Record<(typeof QUIET_DAYS)[number], number>;
  neverStarted: number;
  desktopSetUp: number;
  funnel: { joined: number; recorded: number; practised: number; cameBack: number };
  retention: { cohort: string; size: number; weeks: (number | null)[] }[];
}

/** One labelled link (or "came on their own") and what the people who joined through it did. */
export interface SourceStats {
  /** Null for people who came without a labelled link. */
  source: string | null;
  campaign: string | null;
  content: string | null;
  /** Everyone who started: guests and accounts. */
  started: number;
  accounts: number;
  /** Made at least one recording that was analysed. */
  recorded: number;
  /** Pro now, whether paid or with a tester's code. */
  pro: number;
}

/** People who joined in the range, by the link they came through. Most people first; the owner is left out. */
export function sourceStats(accounts: AccountData[], range: DateRange, now: Date): SourceStats[] {
  const inR = within(range);
  const rows = new Map<string, SourceStats>();
  for (const a of accounts) {
    if (a.role === "owner" || !a.joinedAt || !inR(a.joinedAt)) continue;
    const f = a.cameFrom ?? null;
    const key = JSON.stringify([f?.source, f?.campaign, f?.content]);
    const row = rows.get(key) ?? { source: f?.source ?? null, campaign: f?.campaign ?? null, content: f?.content ?? null, started: 0, accounts: 0, recorded: 0, pro: 0 };
    row.started++;
    if (a.role === "member") row.accounts++;
    if (a.sessions.some((s) => s.status === "done")) row.recorded++;
    if (a.billing?.plan === "pro" && a.billing.proUntil && t(a.billing.proUntil) > now.getTime()) row.pro++;
    rows.set(key, row);
  }
  return [...rows.values()].sort((x, y) => y.started - x.started || (x.source ?? "~").localeCompare(y.source ?? "~") || (x.content ?? "").localeCompare(y.content ?? ""));
}

export const RETENTION_WEEKS = [1, 2, 4, 8];

export function peopleStats(accounts: AccountData[], range: DateRange, now: Date): PeopleStats {
  const inR = within(range);
  const from = range.from.getTime();
  const end = Math.min(range.to.getTime(), now.getTime());
  const acts = new Map(accounts.map((a) => [a.id, activityTimes(a)]));
  const existing = accounts.filter((a) => (joinedAt(a) ?? Infinity) < range.to.getTime() || a.joinedAt === null);

  const practiceTimes = (a: AccountData) => [...a.attempts.map((x) => t(x.at)), ...a.drills.map((x) => t(x.at)), ...a.sessions.filter(isPractice).map((s) => t(s.at))];
  const sourceTimes = (src: string) => (a: AccountData) => a.sessions.filter((s) => s.source === src).map((s) => t(s.at));
  const stat = (times: (a: AccountData) => number[]): Stat => {
    const trend = distinctPerBucket(accounts, range, times);
    const count = accounts.filter((a) => times(a).some((x) => x >= from && x < range.to.getTime())).length;
    return { count, trend };
  };

  const joinedStat = (list: AccountData[]): Stat => ({
    count: list.filter((a) => a.joinedAt && inR(a.joinedAt)).length,
    trend: countPerBucket(
      range,
      list.filter((a) => a.joinedAt).map((a) => t(a.joinedAt!)),
    ),
  });

  const active = accounts.filter((a) => acts.get(a.id)!.some((x) => x >= from && x < range.to.getTime()));
  const newPeople = active.filter((a) => (joinedAt(a) ?? 0) >= from).length;

  const goneQuiet = { 7: 0, 14: 0, 30: 0 } as PeopleStats["goneQuiet"];
  let neverStarted = 0;
  for (const a of existing) {
    const last = lastBefore(acts.get(a.id)!, end);
    if (last === null) {
      neverStarted++;
      continue;
    }
    for (const d of QUIET_DAYS) if (end - last > d * DAY) goneQuiet[d]++;
  }

  // Funnel: people who joined in the range, and how far they got.
  const joined = accounts.filter((a) => {
    const j = joinedAt(a);
    return j !== null && j >= from && j < range.to.getTime();
  });
  const funnel = {
    joined: joined.length,
    recorded: joined.filter((a) => a.sessions.some((s) => !isPractice(s))).length,
    practised: joined.filter((a) => practiceTimes(a).length > 0).length,
    cameBack: joined.filter((a) => {
      const j = joinedAt(a)!;
      return acts.get(a.id)!.some((x) => x >= j + 7 * DAY && x < j + 14 * DAY);
    }).length,
  };

  // Retention: weekly sign-up cohorts within the range (latest 12).
  const cohorts = new Map<string, AccountData[]>();
  for (const a of joined) {
    const j = joinedAt(a)!;
    const k = Math.floor((j - from) / (7 * DAY));
    const key = localDay(from + k * 7 * DAY, range.timeZone);
    cohorts.set(key, [...(cohorts.get(key) ?? []), a]);
  }
  const retention = [...cohorts.entries()]
    .sort((x, y) => y[0].localeCompare(x[0]))
    .slice(0, 12)
    .map(([cohort, members]) => ({
      cohort,
      size: members.length,
      weeks: RETENTION_WEEKS.map((w) => {
        // Only members whose week w has fully passed count.
        const ready = members.filter((a) => joinedAt(a)! + (w + 1) * 7 * DAY <= now.getTime());
        if (!ready.length) return null;
        const back = ready.filter((a) => {
          const j = joinedAt(a)!;
          return acts.get(a.id)!.some((x) => x >= j + w * 7 * DAY && x < j + (w + 1) * 7 * DAY);
        }).length;
        return Math.round((back / ready.length) * 100);
      }),
    }));

  return {
    accountsTotal: existing.length,
    signedUp: joinedStat(accounts.filter((a) => a.role !== "guest")),
    guests: joinedStat(accounts.filter((a) => a.role === "guest")),
    didSomething: stat((a) => acts.get(a.id)!),
    practised: stat(practiceTimes),
    recordedMeeting: stat(sourceTimes("meeting")),
    dictation: stat(sourceTimes("dictation")),
    newPeople,
    returning: active.length - newPeople,
    goneQuiet,
    neverStarted,
    desktopSetUp: accounts.filter((a) => a.desktopKeys.length > 0 || a.desktopLastSeen).length,
    funnel,
    retention,
  };
}

// --- Usage ----------------------------------------------------------------------------------------

export interface UsageStats {
  speechMinutes: { recordings: number; practice: number; trend: number[] };
  recordings: { count: number; bySource: Record<string, number>; trendBySource: Record<string, number[]> };
  trends: { attempts: number[]; drills: number[]; steps: number[]; lessons: number[] };
  perActivePerson: number | null;
  practiceTries: number;
  kept: number;
  readAloud: number;
  stepsFinished: number;
  lessonsFinished: number;
  momentsPractised: number;
  goalsSet: number;
  peopleWithGoals: number;
  /** [weekday 0 = Monday][hour] */
  heatmap: number[][];
  /** Steps finished in the range, by position in the chapter (where people stop). */
  stepReach: number[];
  scoreChange: { people: number; after2: number | null; after4: number | null };
}

export function usageStats(accounts: AccountData[], range: DateRange, activeCount: number): UsageStats {
  const inR = within(range);
  const sessions = accounts.flatMap((a) => a.sessions.filter((s) => inR(s.at)));
  const attempts = accounts.flatMap((a) => a.attempts.filter((x) => inR(x.at)));
  const drills = accounts.flatMap((a) => a.drills.filter((x) => inR(x.at)));
  const bySource: Record<string, number> = {};
  for (const s of sessions) bySource[s.source] = (bySource[s.source] ?? 0) + 1;
  const trendBySource: Record<string, number[]> = {};
  for (const src of Object.keys(bySource)) trendBySource[src] = countPerBucket(range, sessions.filter((s) => s.source === src).map((s) => t(s.at)));

  const recMin = sessions.reduce((n, s) => n + (s.durationSec ?? 0), 0) / 60;
  const pracMin = attempts.reduce((n, x) => n + x.seconds, 0) / 60;
  const minuteTimes = [...sessions.map((s) => t(s.at)), ...attempts.map((x) => t(x.at))];
  const minuteWeights = [...sessions.map((s) => (s.durationSec ?? 0) / 60), ...attempts.map((x) => x.seconds / 60)];

  const heatmap = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  for (const iso of [...sessions.map((s) => s.at), ...attempts.map((x) => x.at), ...drills.map((x) => x.at)]) {
    const { hour, weekday } = localHourAndWeekday(new Date(iso), range.timeZone);
    heatmap[weekday][hour]++;
  }

  const steps = accounts.flatMap((a) => a.steps.filter((s) => inR(s.at)));
  const maxStep = Math.max(-1, ...steps.map((s) => s.stepIndex));
  const stepReach = Array.from({ length: maxStep + 1 }, (_, i) => steps.filter((s) => s.stepIndex === i).length);

  // Does Talk work? Each person's average score in their first week of recordings, against 2 and 4 weeks later.
  const changes2: number[] = [];
  const changes4: number[] = [];
  let people = 0;
  for (const a of accounts) {
    const scored = a.sessions.filter((s) => s.status === "done" && s.score !== null && !isPractice(s));
    if (!scored.length) continue;
    const first = t(scored[0].at);
    const avg = (lo: number, hi: number) => {
      const v = scored.filter((s) => t(s.at) >= first + lo * DAY && t(s.at) < first + hi * DAY).map((s) => s.score!);
      return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null;
    };
    const base = avg(0, 7);
    const w2 = avg(14, 28);
    const w4 = avg(28, 10_000);
    if (base === null || (w2 === null && w4 === null)) continue;
    people++;
    if (w2 !== null) changes2.push(w2 - base);
    if (w4 !== null) changes4.push(w4 - base);
  }
  const mean = (v: number[]) => (v.length ? Math.round((v.reduce((x, y) => x + y, 0) / v.length) * 10) / 10 : null);

  return {
    speechMinutes: { recordings: recMin, practice: pracMin, trend: countPerBucket(range, minuteTimes, minuteWeights) },
    recordings: { count: sessions.length, bySource, trendBySource },
    trends: {
      attempts: countPerBucket(range, attempts.map((x) => t(x.at))),
      drills: countPerBucket(range, drills.map((x) => t(x.at))),
      steps: countPerBucket(range, steps.map((x) => t(x.at))),
      lessons: countPerBucket(range, accounts.flatMap((a) => a.lessonsDone.filter((x) => inR(x.at)).map((x) => t(x.at)))),
    },
    perActivePerson: activeCount ? sessions.length / activeCount : null,
    practiceTries: attempts.length + drills.length,
    kept: attempts.filter((x) => x.kept).length,
    readAloud: drills.length,
    stepsFinished: steps.length,
    lessonsFinished: accounts.flatMap((a) => a.lessonsDone.filter((x) => inR(x.at))).length,
    momentsPractised: accounts.flatMap((a) => a.moments.filter((x) => inR(x.at))).length,
    goalsSet: accounts.reduce((n, a) => n + a.goals.length, 0),
    peopleWithGoals: accounts.filter((a) => a.goals.length > 0).length,
    heatmap,
    stepReach,
    scoreChange: { people, after2: mean(changes2), after4: mean(changes4) },
  };
}

// --- Cost -----------------------------------------------------------------------------------------

export interface CostStats {
  total: number;
  /** What people without an account (guests) cost in the period. Guests who sign up take their history with them. */
  guests: { cost: number; people: number };
  trendByService: Record<string, number[]>;
  callsByService: Record<string, number[]>;
  byService: { key: string; cost: number; calls: number }[];
  byActivity: { key: string; cost: number; calls: number }[];
  byPerson: { id: string; email: string; cost: number }[];
  perSpeakingMinute: number | null;
  perActivePerson: number | null;
  perRecording: number | null;
  topCalls: { at: string; email: string; service: string; activity: string; purpose: string | null; cost: number }[];
  month: { spent: number; forecast: number; azureMinutes: number; label: string };
}

function group(rows: { key: string; cost: number }[]) {
  const m = new Map<string, { key: string; cost: number; calls: number }>();
  for (const r of rows) {
    const g = m.get(r.key) ?? { key: r.key, cost: 0, calls: 0 };
    g.cost += r.cost;
    g.calls++;
    m.set(r.key, g);
  }
  return [...m.values()].sort((a, b) => b.cost - a.cost);
}

export function costStats(accounts: AccountData[], range: DateRange, now: Date, speechMinutes: number, activeCount: number): CostStats {
  const inR = within(range);
  const events = accounts.flatMap((a) => a.usage.filter((u) => inR(u.at)).map((u) => ({ ...u, email: a.email })));
  const total = events.reduce((n, e) => n + e.cost, 0);
  const trendByService: Record<string, number[]> = {};
  for (const svc of new Set(events.map((e) => e.service))) {
    const es = events.filter((e) => e.service === svc);
    trendByService[svc] = countPerBucket(
      range,
      es.map((e) => t(e.at)),
      es.map((e) => e.cost),
    );
  }
  const callsByService: Record<string, number[]> = {};
  for (const svc of Object.keys(trendByService)) callsByService[svc] = countPerBucket(range, events.filter((e) => e.service === svc).map((e) => t(e.at)));
  const perRec = new Map<string, number>();
  for (const e of events) if (e.sessionId) perRec.set(e.sessionId, (perRec.get(e.sessionId) ?? 0) + e.cost);

  // This calendar month, in local time, regardless of the filter: for the budget and the free Azure minutes.
  const today = localDay(now, range.timeZone);
  const monthStartDay = `${today.slice(0, 8)}01`;
  const monthEvents = accounts.flatMap((a) => a.usage.filter((u) => localDay(new Date(u.at), range.timeZone) >= monthStartDay && t(u.at) <= now.getTime()));
  const spent = monthEvents.reduce((n, e) => n + e.cost, 0);
  const [y, m] = today.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dayOfMonth = Number(today.slice(8, 10));

  const guestCosts = accounts.filter((a) => a.role === "guest").map((a) => a.usage.filter((u) => inR(u.at)).reduce((n, u) => n + u.cost, 0));
  return {
    total,
    guests: { cost: guestCosts.reduce((a, b) => a + b, 0), people: guestCosts.filter((c) => c > 0).length },
    trendByService,
    callsByService,
    byService: group(events.map((e) => ({ key: e.service, cost: e.cost }))),
    byActivity: group(events.map((e) => ({ key: e.activity, cost: e.cost }))),
    byPerson: accounts
      .map((a) => ({ id: a.id, email: a.email, cost: a.usage.filter((u) => inR(u.at)).reduce((n, u) => n + u.cost, 0) }))
      .filter((p) => p.cost > 0)
      .sort((a, b) => b.cost - a.cost),
    perSpeakingMinute: speechMinutes > 0 ? total / speechMinutes : null,
    perActivePerson: activeCount ? total / activeCount : null,
    perRecording: perRec.size ? [...perRec.values()].reduce((a, b) => a + b, 0) / perRec.size : null,
    topCalls: [...events]
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 5)
      .map(({ at, email, service, activity, purpose, cost }) => ({ at, email, service, activity, purpose, cost })),
    month: {
      spent,
      forecast: dayOfMonth ? (spent / dayOfMonth) * daysInMonth : spent,
      azureMinutes: monthEvents.filter((e) => e.service.startsWith("azure")).reduce((n, e) => n + e.seconds, 0) / 60,
      label: new Date(`${monthStartDay}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" }),
    },
  };
}

// --- Health ---------------------------------------------------------------------------------------

export interface Problem {
  accountId: string;
  email: string;
  id: string;
  at: string;
  source: string;
  topic: string | null;
  error: string | null;
}

export interface HealthStats {
  analysed: number;
  failed: number;
  waiting: number;
  successRate: number | null;
  lastSuccess: string | null;
  desktopRecent: number;
  desktopTotal: number;
  stuck: Problem[];
  failures: Problem[];
  errorGroups: { message: string; count: number }[];
  trend: { ok: number[]; failed: number[] };
  analysis: AnalysisStats;
}

/** The background worker's jobs (analysis_jobs): how long people wait and how long analysis takes. */
export interface AnalysisStats {
  /** Jobs ever recorded; 0 means the worker hasn't run yet (or the database predates it). */
  everRecorded: number;
  finished: number;
  failed: number;
  retried: number;
  /** Waiting or running right now. */
  waiting: number;
  running: number;
  /** Waiting for a service that refuses every request (no credits, a dead key). Talk resumes them by itself. */
  paused: number;
  avgRunSec: number | null;
  p90RunSec: number | null;
  avgWaitSec: number | null;
  /** Average whole wait for a learner: queued to finished. */
  avgTotalSec: number | null;
  /** Analysis seconds per second of audio. */
  perAudioSec: number | null;
  trend: { runSec: (number | null)[]; waitSec: (number | null)[] };
  /** Failed or retried jobs in the range, newest first, with their technical detail. */
  problems: { accountId: string; email: string; id: string; kind: string; status: string; at: string; attempts: number; error: string | null; detail: string | null }[];
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
function quantile(xs: number[], q: number): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

export function analysisStats(accounts: AccountData[], range: DateRange): AnalysisStats {
  const inR = within(range);
  const all = accounts.flatMap((a) => a.jobs.map((j) => ({ j, a })));
  const ranged = all.filter(({ j }) => inR(j.queuedAt));
  const done = ranged.filter(({ j }) => j.status === "done").map(({ j }) => ({ j, ...jobTimes(j) }));
  const runs = done.map((d) => d.runSec).filter((x): x is number => x !== null);
  const waits = done.map((d) => d.waitSec).filter((x): x is number => x !== null);
  const totals = done.filter((d) => d.j.finishedAt).map((d) => (t(d.j.finishedAt!) - t(d.j.queuedAt)) / 1000);
  const audio = done.filter((d) => d.runSec !== null && d.j.audioSec > 0);
  const perBucket = (pick: (d: (typeof done)[number]) => number | null) =>
    range.buckets.map((_, i) => mean(done.filter((d) => bucketIndex(range.buckets, t(d.j.queuedAt)) === i).map(pick).filter((x): x is number => x !== null)));
  return {
    everRecorded: all.length,
    finished: done.length,
    failed: ranged.filter(({ j }) => j.status === "failed").length,
    retried: ranged.filter(({ j }) => j.attempts > 1 || j.status === "retrying").length,
    // A call recording's job is queued an hour ahead (queued_at in the future: held so its owner can remove it); it
    // isn't waiting for the worker yet.
    waiting: all.filter(({ j }) => (j.status === "queued" && t(j.queuedAt) <= Date.now()) || j.status === "retrying").length,
    running: all.filter(({ j }) => j.status === "running").length,
    paused: all.filter(({ j }) => j.status === "paused").length,
    avgRunSec: mean(runs),
    p90RunSec: quantile(runs, 0.9),
    avgWaitSec: mean(waits),
    avgTotalSec: mean(totals),
    perAudioSec: audio.length ? audio.reduce((n, d) => n + d.runSec!, 0) / audio.reduce((n, d) => n + d.j.audioSec, 0) : null,
    trend: { runSec: perBucket((d) => d.runSec), waitSec: perBucket((d) => d.waitSec) },
    problems: ranged
      .filter(({ j }) => j.status === "failed" || j.status === "retrying" || j.status === "paused" || j.attempts > 1)
      .map(({ j, a }) => ({ accountId: a.id, email: a.email, id: j.id, kind: j.kind, status: j.status, at: j.queuedAt, attempts: j.attempts, error: j.error, detail: j.detail }))
      .sort((x, y) => y.at.localeCompare(x.at)),
  };
}

/** Sign-in attempts in the range: how many worked, failed or were blocked, and where failures came from. */
export interface SignInStats {
  ok: number;
  failed: number;
  blocked: number;
  unverified: number;
  trend: { ok: number[]; failed: number[] };
  byMethod: { key: string; count: number }[];
  /** Failed and blocked attempts per network address, most first. */
  failedByIp: { ip: string; count: number; accounts: number; last: string }[];
  /** Failed and blocked attempts per account (when the email matched one), most first. */
  failedByAccount: { id: string; email: string; count: number; last: string }[];
}

/** Different people who signed in successfully, in the range and per step. */
export function distinctSignedIn(signIns: SignInRow[], range: DateRange): Stat {
  const inR = within(range);
  const ok = signIns.filter((s) => s.outcome === "ok" && s.userId);
  const trend = range.buckets.map(() => new Set<string>());
  for (const s of ok) {
    const i = bucketIndex(range.buckets, t(s.at));
    if (i >= 0) trend[i].add(s.userId!);
  }
  return { count: new Set(ok.filter((s) => inR(s.at)).map((s) => s.userId)).size, trend: trend.map((x) => x.size) };
}

export function signInStats(signIns: SignInRow[], accounts: AccountData[], range: DateRange): SignInStats {
  const inR = within(range);
  const rows = signIns.filter((s) => inR(s.at));
  const bad = rows.filter((s) => s.outcome === "failed" || s.outcome === "blocked");
  const ips = new Map<string, { count: number; users: Set<string>; last: string }>();
  for (const s of bad) {
    const k = s.ip ?? "unknown";
    const g = ips.get(k) ?? { count: 0, users: new Set<string>(), last: s.at };
    g.count++;
    if (s.userId) g.users.add(s.userId);
    if (s.at > g.last) g.last = s.at;
    ips.set(k, g);
  }
  const email = new Map(accounts.map((a) => [a.id, a.email]));
  const perAccount = new Map<string, { count: number; last: string }>();
  for (const s of bad) {
    if (!s.userId) continue;
    const g = perAccount.get(s.userId) ?? { count: 0, last: s.at };
    g.count++;
    if (s.at > g.last) g.last = s.at;
    perAccount.set(s.userId, g);
  }
  const methods = new Map<string, number>();
  for (const s of rows.filter((r) => r.outcome === "ok")) methods.set(s.method, (methods.get(s.method) ?? 0) + 1);
  return {
    ok: rows.filter((s) => s.outcome === "ok").length,
    failed: rows.filter((s) => s.outcome === "failed").length,
    blocked: rows.filter((s) => s.outcome === "blocked").length,
    unverified: rows.filter((s) => s.outcome === "unverified").length,
    trend: {
      ok: countPerBucket(
        range,
        rows.filter((s) => s.outcome === "ok").map((s) => t(s.at)),
      ),
      failed: countPerBucket(
        range,
        bad.map((s) => t(s.at)),
      ),
    },
    byMethod: [...methods].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count),
    failedByIp: [...ips].map(([ip, g]) => ({ ip, count: g.count, accounts: g.users.size, last: g.last })).sort((a, b) => b.count - a.count),
    failedByAccount: [...perAccount]
      .map(([id, g]) => ({ id, email: email.get(id) ?? id, count: g.count, last: g.last }))
      .sort((a, b) => b.count - a.count),
  };
}

/** Groups similar errors: the text before the first colon or bracket, without numbers and ids. */
export function errorKind(error: string | null): string {
  if (!error) return "No error text";
  const head = error.split(/[:(\n]/)[0].replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, "…").replace(/\d+/g, "N").trim();
  return head.length > 80 ? `${head.slice(0, 77)}…` : head || error.slice(0, 80);
}

export function healthStats(accounts: AccountData[], range: DateRange, now: Date): HealthStats {
  const inR = within(range);
  const all = accounts.flatMap((a) => a.sessions.map((s) => ({ s, a })));
  const ranged = all.filter(({ s }) => inR(s.at));
  const analysed = ranged.filter(({ s }) => s.status === "done").length;
  const failedRows = ranged.filter(({ s }) => s.status === "failed");
  const toProblem = ({ s, a }: { s: SessionRow; a: AccountData }): Problem => ({ accountId: a.id, email: a.email, id: s.id, at: s.at, source: s.source, topic: s.topic, error: s.error });
  const groups = new Map<string, number>();
  for (const { s } of failedRows) groups.set(errorKind(s.error), (groups.get(errorKind(s.error)) ?? 0) + 1);
  const stuckBefore = now.getTime() - STUCK_AFTER_MIN * 60_000;
  const lastSeen = (a: AccountData) => Math.max(a.desktopLastSeen ? t(a.desktopLastSeen) : 0, ...a.desktopKeys.map((k) => (k.lastUsedAt ? t(k.lastUsedAt) : 0)));
  const done = all.filter(({ s }) => s.status === "done").map(({ s }) => s.at);
  return {
    analysed,
    failed: failedRows.length,
    waiting: all.filter(({ s }) => s.status === "needs_speaker").length,
    successRate: analysed + failedRows.length ? Math.round((analysed / (analysed + failedRows.length)) * 100) : null,
    lastSuccess: done.sort().at(-1) ?? null,
    desktopRecent: accounts.filter((a) => now.getTime() - lastSeen(a) < DAY).length,
    desktopTotal: accounts.filter((a) => a.desktopKeys.length > 0 || a.desktopLastSeen).length,
    stuck: all
      .filter(({ s }) => s.status === "processing" && t(s.at) < stuckBefore)
      .map(toProblem)
      .sort((a, b) => b.at.localeCompare(a.at)),
    failures: failedRows.map(toProblem).sort((a, b) => b.at.localeCompare(a.at)),
    errorGroups: [...groups.entries()].map(([message, count]) => ({ message, count })).sort((a, b) => b.count - a.count),
    analysis: analysisStats(accounts, range),
    trend: {
      ok: countPerBucket(
        range,
        ranged.filter(({ s }) => s.status === "done").map(({ s }) => t(s.at)),
      ),
      failed: countPerBucket(
        range,
        failedRows.map(({ s }) => t(s.at)),
      ),
    },
  };
}

// --- People list and detail -------------------------------------------------------------------------

export type PersonStatus = "active" | "quiet7" | "quiet14" | "quiet30" | "never";

export interface PersonRow {
  id: string;
  email: string;
  role: string;
  joinedAt: string | null;
  lastActivity: string | null;
  status: PersonStatus;
  minutes: number;
  recordings: number;
  practice: number;
  cost: number;
  costAllTime: number;
}

export function personStatus(last: number | null, now: Date): PersonStatus {
  if (last === null) return "never";
  const days = (now.getTime() - last) / DAY;
  if (days <= 7) return "active";
  if (days <= 14) return "quiet7";
  if (days <= 30) return "quiet14";
  return "quiet30";
}

export function personRow(a: AccountData, range: DateRange, now: Date): PersonRow {
  const inR = within(range);
  const times = activityTimes(a);
  const last = times.length ? times[times.length - 1] : null;
  const sessions = a.sessions.filter((s) => inR(s.at));
  const attempts = a.attempts.filter((x) => inR(x.at));
  return {
    id: a.id,
    email: a.email,
    role: a.role,
    joinedAt: a.joinedAt ?? (times.length ? new Date(times[0]).toISOString() : null),
    lastActivity: last === null ? null : new Date(last).toISOString(),
    status: personStatus(last, now),
    minutes: (sessions.reduce((n, s) => n + (s.durationSec ?? 0), 0) + attempts.reduce((n, x) => n + x.seconds, 0)) / 60,
    recordings: sessions.length,
    practice: attempts.length + a.drills.filter((x) => inR(x.at)).length,
    cost: a.usage.filter((u) => inR(u.at)).reduce((n, u) => n + u.cost, 0),
    costAllTime: a.usage.reduce((n, u) => n + u.cost, 0),
  };
}

export type SortKey = "last" | "joined" | "minutes" | "practice" | "cost" | "email";

export function sortPeople(rows: PersonRow[], sort: SortKey, q: string): PersonRow[] {
  const needle = q.trim().toLowerCase();
  const filtered = needle ? rows.filter((r) => r.email.toLowerCase().includes(needle)) : rows;
  const by: Record<SortKey, (a: PersonRow, b: PersonRow) => number> = {
    last: (a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? ""),
    joined: (a, b) => (b.joinedAt ?? "").localeCompare(a.joinedAt ?? ""),
    minutes: (a, b) => b.minutes - a.minutes,
    practice: (a, b) => b.practice - a.practice,
    cost: (a, b) => b.cost - a.cost,
    email: (a, b) => a.email.localeCompare(b.email),
  };
  return [...filtered].sort(by[sort] ?? by.last);
}

export interface TimelineItem {
  at: string;
  kind: "recording" | "practice" | "read-aloud" | "step" | "lesson" | "moment" | "joined" | "sign-in";
  text: string;
  detail?: string;
  tone?: "bad" | "warn";
}

export const SIGN_IN_METHOD: Record<string, string> = { password: "password", google: "Google", desktop: "desktop app", "sign-up": "sign-up", reset: "password reset" };

const SOURCE_NAME: Record<string, string> = { meeting: "Meeting", dictation: "Dictation", practice: "Practice recording" };

export function timeline(a: AccountData, range: DateRange, limit = 150): TimelineItem[] {
  const inR = within(range);
  const items: TimelineItem[] = [
    ...a.sessions.map(
      (s): TimelineItem => ({
        at: s.at,
        kind: "recording",
        text: `${SOURCE_NAME[s.source] ?? s.source}${s.topic ? `: ${s.topic}` : ""}${s.durationSec ? `, ${Math.max(1, Math.round(s.durationSec / 60))} min` : ""}`,
        detail: s.status === "failed" ? `Failed: ${s.error ?? "no error text"}` : s.status === "done" ? (s.score !== null ? `Score ${s.score}` : undefined) : s.status.replace("_", " "),
        tone: s.status === "failed" ? "bad" : s.status === "processing" || s.status === "needs_speaker" ? "warn" : undefined,
      }),
    ),
    ...a.attempts.map((x): TimelineItem => ({ at: x.at, kind: "practice", text: `Tried step ${x.stepIndex + 1} of a chapter`, detail: x.kept ? "kept" : undefined })),
    ...a.drills.map((x): TimelineItem => ({ at: x.at, kind: "read-aloud", text: "Read-aloud retry", detail: `score ${Math.round(x.score)}` })),
    ...a.steps.map((x): TimelineItem => ({ at: x.at, kind: "step", text: `Finished step ${x.stepIndex + 1} of a chapter` })),
    ...a.lessonsDone.map((x): TimelineItem => ({ at: x.at, kind: "lesson", text: "Finished a lesson" })),
    ...a.moments.map((x): TimelineItem => ({ at: x.at, kind: "moment", text: "Practised a moment from a recording" })),
    ...(a.joinedAt ? [{ at: a.joinedAt, kind: "joined" as const, text: a.role === "guest" ? "Started as a guest" : "Signed up" }] : []),
    ...a.signIns.map(
      (x): TimelineItem => ({
        at: x.at,
        kind: "sign-in",
        text: x.outcome === "ok" ? `Signed in (${SIGN_IN_METHOD[x.method] ?? x.method})` : `Sign-in ${x.outcome} (${SIGN_IN_METHOD[x.method] ?? x.method})`,
        tone: x.outcome === "failed" || x.outcome === "blocked" ? "bad" : x.outcome === "unverified" ? "warn" : undefined,
      }),
    ),
  ];
  return items
    .filter((i) => inR(i.at))
    .sort((x, y) => y.at.localeCompare(x.at))
    .slice(0, limit);
}

// --- Revenue (Stripe) ---------------------------------------------------------------------------------

export interface RevenueStats {
  /** "live" once a real payment exists; until then the numbers are Stripe test-mode payments. */
  mode: "live" | "test" | "none";
  /** Money in during the period, after refunds, in dollars. */
  net: number;
  refunds: number;
  proPayments: number;
  topUps: number;
  failed: number;
  /** Right now, whatever the filter says. */
  proActive: number;
  proCancelling: number;
  proPastDue: number;
  freeAccounts: number;
  /** Monthly recurring revenue: Pro accounts that will renew, times the price. Testers on a free code don't count. */
  mrr: number;
}

/** Pro's price in dollars (the site's src/lib/billing/stripe.ts). */
export const PRO_PRICE = 9.99;

export function revenueStats(accounts: AccountData[], range: DateRange, now: Date): RevenueStats {
  const all = accounts.flatMap((a) => a.payments ?? []);
  const mode: RevenueStats["mode"] = all.some((p) => p.livemode) ? "live" : all.length ? "test" : "none";
  const inR = within(range);
  const mine = all.filter((p) => p.livemode === (mode === "live") && inR(p.at));
  const paid = mine.filter((p) => p.status !== "failed");
  const nowMs = now.getTime();
  const pro = accounts.filter((a) => a.billing?.plan === "pro" && a.billing.proUntil && t(a.billing.proUntil) > nowMs);
  const cancelling = pro.filter((a) => a.billing!.cancelAtPeriodEnd || a.billing!.status === "canceled");
  // On a tester's code: their newest Pro payment was $0.
  const free = (a: AccountData) => (a.payments ?? []).filter((p) => p.kind === "pro" && p.status === "paid").sort((x, y) => t(y.at) - t(x.at))[0]?.amount === 0;
  const paying = pro.filter((a) => !cancelling.includes(a) && !free(a));
  return {
    mode,
    net: paid.reduce((n, p) => n + p.amount - p.refunded, 0) / 100,
    refunds: paid.reduce((n, p) => n + p.refunded, 0) / 100,
    proPayments: paid.filter((p) => p.kind === "pro" && p.amount > 0).length,
    topUps: paid.filter((p) => p.kind === "top-up").length,
    failed: mine.filter((p) => p.status === "failed").length,
    proActive: pro.length,
    proCancelling: cancelling.length,
    proPastDue: pro.filter((a) => a.billing!.status === "past_due").length,
    freeAccounts: accounts.filter((a) => a.role === "member" && !pro.includes(a)).length,
    mrr: Math.round(paying.length * PRO_PRICE * 100) / 100,
  };
}
