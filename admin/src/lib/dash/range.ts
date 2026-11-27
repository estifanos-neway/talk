/**
 * The admin dashboard's date filter: which stretch of time every number on the page covers, and how its graphs are
 * split into steps (hours, days or weeks). Calendar days are the owner's local days (TALK_TIME_ZONE, default
 * Africa/Addis_Ababa), not UTC.
 */

export const DEFAULT_TIME_ZONE = "Africa/Addis_Ababa";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export type RangeKey = "today" | "yesterday" | "7d" | "30d" | "6m" | "day" | "custom";

export const PRESETS: { key: Exclude<RangeKey, "day" | "custom">; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "6m", label: "Last 6 months" },
];

export interface Bucket {
  start: number; // ms, inclusive
  end: number; // ms, exclusive
  label: string;
}

export interface DateRange {
  key: RangeKey;
  /** Start (inclusive) and end (exclusive), as instants. */
  from: Date;
  to: Date;
  /** Local calendar dates for the form, YYYY-MM-DD; `toDay` is the last day included. */
  fromDay: string;
  toDay: string;
  label: string;
  step: "hour" | "day" | "week";
  buckets: Bucket[];
  timeZone: string;
}

/** Minutes the zone is ahead of UTC at an instant. */
export function zoneOffsetMinutes(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60_000);
}

/** The local calendar date (YYYY-MM-DD) of an instant. */
export function localDay(at: Date | number, timeZone: string): string {
  const d = typeof at === "number" ? new Date(at) : at;
  return new Date(d.getTime() + zoneOffsetMinutes(timeZone, d) * 60_000).toISOString().slice(0, 10);
}

/** The instant a local calendar date starts. */
export function dayStart(day: string, timeZone: string): Date {
  const guess = new Date(`${day}T00:00:00.000Z`);
  const first = new Date(guess.getTime() - zoneOffsetMinutes(timeZone, guess) * 60_000);
  // Re-check once in case the offset differs at the real start (daylight saving).
  return new Date(guess.getTime() - zoneOffsetMinutes(timeZone, first) * 60_000);
}

export function addDays(day: string, n: number): string {
  return new Date(new Date(`${day}T00:00:00.000Z`).getTime() + n * DAY).toISOString().slice(0, 10);
}

/** Local hour (0-23) and weekday (0 = Monday) of an instant, for the when-people-use-it grid. */
export function localHourAndWeekday(at: Date, timeZone: string): { hour: number; weekday: number } {
  const local = new Date(at.getTime() + zoneOffsetMinutes(timeZone, at) * 60_000);
  return { hour: local.getUTCHours(), weekday: (local.getUTCDay() + 6) % 7 };
}

const isDay = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

function fmtDay(day: string, withYear = false) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
}

/**
 * Reads the filter from the page's query string: `range` is a preset, `day` (YYYY-MM-DD) is one day, `from`/`to`
 * a custom range of whole days (both included). Anything unreadable falls back to the last 30 days.
 */
export function parseRange(params: Record<string, string | string[] | undefined>, now = new Date(), timeZone = DEFAULT_TIME_ZONE): DateRange {
  const get = (k: string) => {
    const v = params[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const today = localDay(now, timeZone);
  let key = (get("range") as RangeKey) || "30d";
  let fromDay: string;
  let toDay: string;
  const day = get("day");
  const from = get("from");
  const to = get("to");
  if (key === "day" || (!get("range") && isDay(day))) {
    key = isDay(day) ? "day" : "30d";
  } else if (key === "custom" || (!get("range") && (isDay(from) || isDay(to)))) {
    key = isDay(from) || isDay(to) ? "custom" : "30d";
  }
  switch (key) {
    case "today":
      fromDay = toDay = today;
      break;
    case "yesterday":
      fromDay = toDay = addDays(today, -1);
      break;
    case "7d":
      fromDay = addDays(today, -6);
      toDay = today;
      break;
    case "6m": {
      const d = new Date(`${today}T00:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() - 6);
      fromDay = addDays(d.toISOString().slice(0, 10), 1);
      toDay = today;
      break;
    }
    case "day":
      fromDay = toDay = day!;
      break;
    case "custom": {
      const a = isDay(from) ? from : isDay(to) ? to : today;
      const b = isDay(to) ? to : a;
      [fromDay, toDay] = a <= b ? [a, b] : [b, a];
      break;
    }
    default:
      key = "30d";
      fromDay = addDays(today, -29);
      toDay = today;
  }
  const start = dayStart(fromDay, timeZone);
  const end = dayStart(addDays(toDay, 1), timeZone);
  const days = Math.round((end.getTime() - start.getTime()) / DAY);
  const step = days <= 2 ? "hour" : days <= 92 ? "day" : "week";
  const preset = PRESETS.find((p) => p.key === key);
  const sameYear = fromDay.slice(0, 4) === toDay.slice(0, 4) && fromDay.slice(0, 4) === today.slice(0, 4);
  const label = preset
    ? `${preset.label} (${fromDay === toDay ? fmtDay(fromDay) : `${fmtDay(fromDay, !sameYear)} to ${fmtDay(toDay, !sameYear)}`})`
    : fromDay === toDay
      ? fmtDay(fromDay, true)
      : `${fmtDay(fromDay, !sameYear)} to ${fmtDay(toDay, true)}`;
  return { key, from: start, to: end, fromDay, toDay, label, step, buckets: makeBuckets(start, end, fromDay, step, timeZone), timeZone };
}

function makeBuckets(start: Date, end: Date, fromDay: string, step: DateRange["step"], timeZone: string): Bucket[] {
  const out: Bucket[] = [];
  if (step === "hour") {
    for (let t = start.getTime(); t < end.getTime(); t += HOUR) {
      const local = new Date(t + zoneOffsetMinutes(timeZone, new Date(t)) * 60_000);
      out.push({ start: t, end: Math.min(t + HOUR, end.getTime()), label: `${fmtDay(local.toISOString().slice(0, 10))} ${String(local.getUTCHours()).padStart(2, "0")}:00` });
    }
    return out;
  }
  const size = step === "day" ? 1 : 7;
  for (let d = fromDay; ; d = addDays(d, size)) {
    const s = dayStart(d, timeZone).getTime();
    if (s >= end.getTime()) break;
    const e = Math.min(dayStart(addDays(d, size), timeZone).getTime(), end.getTime());
    out.push({ start: s, end: e, label: step === "day" ? fmtDay(d) : `Week of ${fmtDay(d)}` });
  }
  return out;
}

/** The query string for a range, to keep the filter when moving between dashboard pages. */
export function rangeQuery(r: Pick<DateRange, "key" | "fromDay" | "toDay">): string {
  if (r.key === "day") return `range=day&day=${r.fromDay}`;
  if (r.key === "custom") return `range=custom&from=${r.fromDay}&to=${r.toDay}`;
  return `range=${r.key}`;
}

/** Index of the bucket an instant falls in, or -1. */
export function bucketIndex(buckets: Bucket[], t: number): number {
  if (!buckets.length || t < buckets[0].start || t >= buckets[buckets.length - 1].end) return -1;
  let lo = 0;
  let hi = buckets.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (t < buckets[mid].start) hi = mid - 1;
    else if (t >= buckets[mid].end) lo = mid + 1;
    else return mid;
  }
  return -1;
}
