import type { AccountData, InviteRow, SessionRow } from "./data";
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
  signedUp: Stat | null; // null until accounts are switched on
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
  invites: { made: number; used: number } | null;
}

export const RETENTION_WEEKS = [1, 2, 4, 8];

export function peopleStats(accounts: AccountData[], range: DateRange, now: Date, multiUser: boolean, invites: InviteRow[]): PeopleStats {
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
    signedUp: multiUser
      ? { count: accounts.filter((a) => a.joinedAt && inR(a.joinedAt)).length, trend: countPerBucket(range, accounts.filter((a) => a.joinedAt).map((a) => t(a.joinedAt!))) }
      : null,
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
    invites: multiUser ? { made: invites.filter((i) => inR(i.createdAt)).length, used: invites.filter((i) => i.usedAt && inR(i.usedAt)).length } : null,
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

  return {
    total,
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
  kind: "recording" | "practice" | "read-aloud" | "step" | "lesson" | "moment" | "joined";
  text: string;
  detail?: string;
  tone?: "bad" | "warn";
}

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
    ...(a.joinedAt ? [{ at: a.joinedAt, kind: "joined" as const, text: "Signed up" }] : []),
  ];
  return items
    .filter((i) => inR(i.at))
    .sort((x, y) => y.at.localeCompare(x.at))
    .slice(0, limit);
}
