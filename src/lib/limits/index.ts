import "server-only";
import {
  getBillingPlan,
  getLimitUser,
  guestNetworkSeconds,
  insertSpeechUsage,
  listLimitAlerts,
  recordLimitAlert,
  spendBreakdown,
  spendSince,
  speechTotals,
} from "../db";
import { LearnerError } from "../jobs/errors";
import { BUILT_IN_USER_ID } from "../user";
import { caps, MIN_USEFUL_SECONDS, type Caps } from "./config";
import type { Meter } from "./meter";
import { MESSAGES, minutesMessage, type LimitAction, type LimitCode } from "./messages";
import { allowanceFor, dayKey, dayStart, monthKey, monthStart, type Allowance, type PlanName } from "./periods";

/**
 * Talk's plans and spending limits in one place. Every paid check of someone's voice goes through two calls:
 *
 *   const { leftSec } = await checkCanAnalyse(userId, meter);   // throws LimitError with a message for the learner
 *   ... cut the audio to leftSec, score it ...
 *   await chargeSpeech(userId, { kind, ref, seconds, meter });   // books the minutes once
 *
 * Speaking minutes are minutes of the learner's own voice after silences are cut. Spending comes from the usage log
 * (usage_events), which every paid call already writes.
 */

export { type Meter, meterFrom } from "./meter";

/** A limit stopped the request. Also a LearnerError, so the worker fails the job at once with this message. */
export class LimitError extends LearnerError {
  constructor(
    readonly code: LimitCode,
    message: string,
    readonly action: LimitAction | null = null,
  ) {
    super(message);
  }
  get status() {
    return this.code === "minutes" || this.code === "guest-network" ? 402 : this.code === "daily" ? 429 : 503;
  }
}

export const isLimitError = (err: unknown): err is LimitError => err instanceof LimitError;

/** The JSON answer for a limit, the same shape on every route: { error, limit: { code, action } }. */
export function limitResponse(err: LimitError): Response {
  return Response.json({ error: err.message, limit: { code: err.code, action: err.action } }, { status: err.status });
}

export interface MinutesStatus {
  plan: PlanName;
  /** The plan's minutes for this period, in seconds (Infinity: no limit). */
  planSec: number;
  usedSec: number;
  /** Top-up minutes left. */
  creditsSec: number;
  /** Everything left: the plan's remaining minutes plus top-ups. */
  leftSec: number;
  /** When fresh plan minutes arrive (ISO), or null. */
  renews: string | null;
  firstMonth: boolean;
}

const ownerEmail = () => process.env.TALK_OWNER_EMAIL?.trim().toLowerCase() || null;

async function allowance(userId: string, now: Date): Promise<Allowance> {
  const [user, plan] = await Promise.all([getLimitUser(userId), getBillingPlan(userId)]);
  if (!user) throw new Error(`No user ${userId}.`);
  const unlimited = userId === BUILT_IN_USER_ID || (!!ownerEmail() && user.email.toLowerCase() === ownerEmail());
  return allowanceFor({ createdAt: user.createdAt, isAnonymous: user.isAnonymous, unlimited }, plan, now);
}

/** How many speaking minutes this person has used and has left. */
export async function minutesStatus(userId: string, now = new Date()): Promise<MinutesStatus> {
  const a = await allowance(userId, now);
  return statusOf(userId, a);
}

async function statusOf(userId: string, a: Allowance): Promise<MinutesStatus> {
  if (a.plan === "unlimited") return { plan: a.plan, planSec: Infinity, usedSec: 0, creditsSec: 0, leftSec: Infinity, renews: null, firstMonth: false };
  const { usedSec, creditsSec } = await speechTotals(userId, a.start);
  const planLeft = Math.max(0, a.seconds - usedSec);
  return {
    plan: a.plan,
    planSec: a.seconds,
    usedSec,
    creditsSec: a.plan === "guest" ? 0 : creditsSec,
    leftSec: planLeft + (a.plan === "guest" ? 0 : creditsSec),
    renews: a.renews?.toISOString() ?? null,
    firstMonth: a.firstMonth,
  };
}

/**
 * Checks that this person may have their voice checked now, and returns how many seconds of speech are left (the
 * caller cuts longer audio to that). Throws LimitError when a limit stops them: their minutes, the guest minutes on
 * their network, their own daily spending, or what all free accounts (or all guests) may spend today.
 */
export async function checkCanAnalyse(userId: string, meter: Meter | null, now = new Date()): Promise<{ leftSec: number; status: MinutesStatus }> {
  const a = await allowance(userId, now);
  const status = await statusOf(userId, a);
  if (a.plan === "unlimited") return { leftSec: Infinity, status };

  let leftSec = status.leftSec;
  if (leftSec < MIN_USEFUL_SECONDS) {
    const m = minutesMessage(a);
    throw new LimitError("minutes", m.message, m.action);
  }
  const c = caps();
  if (a.plan === "guest" && meter?.network) {
    const used = await guestNetworkSeconds(meter.network, dayStart(now));
    const networkLeft = c.guestNetworkDailySeconds - used;
    if (networkLeft < MIN_USEFUL_SECONDS) throw new LimitError("guest-network", MESSAGES.guestNetwork.message, MESSAGES.guestNetwork.action);
    leftSec = Math.min(leftSec, networkLeft);
  }

  const mine = await spendSince(userId, dayStart(now));
  if (mine >= c.perAccountDaily[a.plan]) throw new LimitError("daily", MESSAGES.daily.message);

  if (a.plan === "free" || a.plan === "guest") {
    const o = await overview(now);
    const stop =
      (a.plan === "free" ? o.today.free >= c.freeDaily : o.today.guest >= c.guestDaily) ||
      o.month.openai >= c.openaiMonthly * c.providerStopAt ||
      o.month.azure >= c.azureMonthly * c.providerStopAt;
    if (stop) throw new LimitError("busy", MESSAGES.busy.message, a.plan === "guest" ? null : { label: "See plans", href: "/pricing" });
  }
  return { leftSec, status };
}

/**
 * Books the seconds of speech that were scored, once per recording, drill or try (calling again does nothing).
 * Called only after scoring worked, so a failure on our side never costs the learner minutes.
 */
export async function chargeSpeech(userId: string, u: { kind: "recording" | "drill" | "attempt" | "accent"; ref: string; seconds: number; meter: Meter | null }, now = new Date()) {
  const a = await allowance(userId, now);
  const seconds = Math.max(0, Math.round(u.seconds * 10) / 10);
  if (!seconds) return false;
  return insertSpeechUsage(userId, {
    kind: u.kind,
    ref: u.ref,
    seconds,
    guest: a.plan === "guest",
    network: a.plan === "guest" ? (u.meter?.network ?? null) : null,
    periodStart: a.start,
    planSeconds: a.plan === "guest" ? 0 : a.seconds, // guests never have top-ups
  });
}

// --- Everyone's spending ----------------------------------------------------------------------------

export interface LimitsOverview {
  caps: Caps;
  /** Today (UTC) so far: free accounts, guests, everyone else. */
  today: { free: number; guest: number; other: number };
  /** This month (UTC) so far, per provider. */
  month: { openai: number; azure: number };
  /** Warnings recorded today and this month. */
  alerts: { period: string; kind: string; at: string; spent: number; cap: number }[];
}

const OPENAI_SERVICES = new Set(["openai-transcribe", "openai-tts"]);
const AZURE_SERVICES = new Set(["azure-pronunciation", "azure-transcribe"]);

function providerTotals(byService: Record<string, number>) {
  const llmIsOpenai = (process.env.LLM_PROVIDER || "anthropic").toLowerCase() === "openai";
  let openai = 0;
  let azure = 0;
  for (const [service, cost] of Object.entries(byService)) {
    if (OPENAI_SERVICES.has(service) || (service === "llm" && llmIsOpenai)) openai += cost;
    if (AZURE_SERVICES.has(service)) azure += cost;
  }
  return { openai, azure };
}

let cached: { at: number; value: LimitsOverview } | null = null;
const CACHE_MS = 20_000;

/** Today's and this month's spending against the caps, recording a warning the first time one is near or reached. */
export async function overview(now = new Date(), fresh = false): Promise<LimitsOverview> {
  if (!fresh && cached && now.getTime() - cached.at < CACHE_MS) return cached.value;
  const c = caps();
  const [day, month] = await Promise.all([spendBreakdown(dayStart(now), ownerEmail()), spendBreakdown(monthStart(now), ownerEmail())]);
  const providers = providerTotals(month.byService);
  const checks: [string, string, number, number][] = [
    [dayKey(now), "free-accounts", day.free, c.freeDaily],
    [dayKey(now), "guests", day.guest, c.guestDaily],
    [monthKey(now), "openai-month", providers.openai, c.openaiMonthly],
    [monthKey(now), "azure-month", providers.azure, c.azureMonthly],
  ];
  for (const [period, kind, spent, cap] of checks) {
    if (cap <= 0) continue;
    for (const [level, share] of [["near", c.warnAt], ["reached", 1]] as const) {
      if (spent < cap * share) continue;
      const first = await recordLimitAlert({ period, kind: `${kind}-${level}`, spent, cap }).catch(() => false);
      if (first) console.warn(`[limits] ALERT ${kind} ${level}: $${spent.toFixed(2)} of $${cap.toFixed(2)} (${period})`);
    }
  }
  const alerts = await listLimitAlerts([dayKey(now), monthKey(now)]);
  const value: LimitsOverview = { caps: c, today: { free: day.free, guest: day.guest, other: day.other }, month: providers, alerts };
  cached = { at: now.getTime(), value };
  return value;
}

/** For tests. */
export function resetLimitsCache() {
  cached = null;
}

/** The person's minutes in whole minutes, for the site and the desktop app (GET /api/limits). */
export function minutesView(s: MinutesStatus): import("./words").MinutesView {
  const m = (sec: number) => Math.floor(sec / 60);
  const finite = Number.isFinite(s.leftSec);
  return {
    plan: s.plan,
    planMin: Number.isFinite(s.planSec) ? Math.round(s.planSec / 60) : null,
    usedMin: Math.ceil(s.usedSec / 60),
    leftMin: finite ? m(s.leftSec) : null,
    creditsMin: m(s.creditsSec),
    renews: s.renews,
    firstMonth: s.firstMonth,
    out: finite && s.leftSec < MIN_USEFUL_SECONDS,
  };
}
