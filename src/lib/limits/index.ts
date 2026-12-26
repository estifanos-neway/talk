import "server-only";
import {
  getBillingPlan,
  getLimitUser,
  guestDeviceSeconds,
  guestNetworkSeconds,
  insertSpeechUsage,
  listLimitAlerts,
  ownerSpendSince,
  recordLimitAlert,
  spendBreakdown,
  spendSince,
  speechTotals,
} from "../db";
import { LearnerError } from "../jobs/errors";
import { BUILT_IN_USER_ID } from "../user";
import { sendBudgetAlert, sendCreditAlert, sendSpendAlert } from "./alerts";
import { budgetView, creditView, paceStart } from "./budget";
import { caps, MIN_USEFUL_SECONDS, type Caps } from "./config";
import type { Meter } from "./meter";
import { MESSAGES, minutesMessage, type LimitAction, type LimitCode } from "./messages";
import { addMonths, allowanceFor, dayKey, dayStart, monthKey, monthStart, type Allowance, type PlanName } from "./periods";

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
    return this.code === "minutes" || this.code === "guest-network" || this.code === "guest-device" ? 402 : this.code === "daily" ? 429 : 503;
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

/**
 * How many speaking minutes this person has used and has left. For a guest in the phone app (`meter.device`), what
 * is left is also bounded by the guest minutes already used on that phone, so a fresh install shows what is really left.
 */
export async function minutesStatus(userId: string, now = new Date(), meter: Meter | null = null): Promise<MinutesStatus> {
  const a = await allowance(userId, now);
  return statusOf(userId, a, meter);
}

async function statusOf(userId: string, a: Allowance, meter: Meter | null): Promise<MinutesStatus> {
  if (a.plan === "unlimited") return { plan: a.plan, planSec: Infinity, usedSec: 0, creditsSec: 0, leftSec: Infinity, renews: null, firstMonth: false };
  const { usedSec, creditsSec } = await speechTotals(userId, a.start);
  let planLeft = Math.max(0, a.seconds - usedSec);
  if (a.plan === "guest" && meter?.device) planLeft = Math.min(planLeft, Math.max(0, caps().guestDeviceSeconds - (await guestDeviceSeconds(meter.device))));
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
 * their network or phone, their own daily spending, or (free and guest checks only) a provider's month being fully spent.
 */
export async function checkCanAnalyse(userId: string, meter: Meter | null, now = new Date()): Promise<{ leftSec: number; status: MinutesStatus }> {
  const a = await allowance(userId, now);
  const status = await statusOf(userId, a, null);
  if (a.plan === "unlimited") return { leftSec: Infinity, status };

  let leftSec = status.leftSec;
  if (leftSec < MIN_USEFUL_SECONDS) {
    const m = minutesMessage(a);
    throw new LimitError("minutes", m.message, m.action);
  }
  const c = caps();
  // From the phone apps: all guests on one phone share one guest's minutes, so a new install brings no new ones.
  if (a.plan === "guest" && meter?.device) {
    const deviceLeft = c.guestDeviceSeconds - (await guestDeviceSeconds(meter.device));
    if (deviceLeft < MIN_USEFUL_SECONDS) throw new LimitError("guest-device", MESSAGES.guestDevice.message, MESSAGES.guestDevice.action);
    leftSec = Math.min(leftSec, deviceLeft);
  }
  if (a.plan === "guest" && meter?.network) {
    const used = await guestNetworkSeconds(meter.network, dayStart(now));
    const networkLeft = c.guestNetworkDailySeconds - used;
    if (networkLeft < MIN_USEFUL_SECONDS) throw new LimitError("guest-network", MESSAGES.guestNetwork.message, MESSAGES.guestNetwork.action);
    leftSec = Math.min(leftSec, networkLeft);
  }

  const mine = await spendSince(userId, dayStart(now));
  if (mine >= c.perAccountDaily[a.plan]) throw new LimitError("daily", MESSAGES.daily.message);

  if (a.plan === "free" || a.plan === "guest") {
    // No daily pool: the only wall for free use as a whole is a provider's month being fully spent.
    if (providerMonthSpent(await overview(now))) throw new LimitError("busy", MESSAGES.busy.message, a.plan === "guest" ? null : { label: "See plans", href: "/pricing" });
  }
  return { leftSec, status };
}

/** True when a provider's month is fully spent, which pauses free and guest checks. */
export const providerMonthSpent = (o: LimitsOverview) => o.month.openai >= o.caps.openaiMonthly || o.month.azure >= o.caps.azureMonthly;

/** A limit that would refuse this person's recording right now, so a page can say so before they talk. */
export interface Refusal {
  code: LimitCode;
  message: string;
  action: LimitAction | null;
  /** For "busy" (free recordings paused): the day free recordings are back at the latest, ISO. */
  until: string | null;
}

export async function refusalNow(userId: string, meter: Meter | null, now = new Date()): Promise<Refusal | null> {
  try {
    await checkCanAnalyse(userId, meter, now);
    return null;
  } catch (err) {
    if (!isLimitError(err)) throw err;
    // Spending is counted per calendar month (UTC), so a spent month ends with the month, or sooner if a limit is raised.
    return { code: err.code, message: err.message, action: err.action, until: err.code === "busy" ? addMonths(monthStart(now), 1).toISOString() : null };
  }
}

/**
 * For someone with an account whose voice can't be checked right now: they practise without a score instead, and
 * nothing they say is sent (docs/limits.md). Null when scoring works. Guests get the invite to make an account, which
 * brings them minutes at once.
 */
export async function unscoredNow(userId: string, now = new Date()): Promise<import("./words").Unscored | null> {
  const refusal = await refusalNow(userId, null, now);
  if (!refusal) return null;
  const { plan, renews } = await minutesStatus(userId, now);
  if (plan === "guest") return null;
  if (refusal.code === "minutes") return { why: "minutes", back: renews };
  if (refusal.code === "busy") return { why: "paused", back: refusal.until };
  return { why: "daily", back: new Date(dayStart(now).getTime() + 86_400_000).toISOString() };
}

/** Whether free recordings are paused for this person (false on Pro, which never pauses). */
export async function freeChecksPaused(userId: string, now = new Date()): Promise<boolean> {
  const { plan } = await allowance(userId, now);
  return (plan === "free" || plan === "guest") && providerMonthSpent(await overview(now));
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
    device: a.plan === "guest" ? (u.meter?.device ?? null) : null,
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
  /** The last hour, per provider. */
  hour: { openai: number; azure: number };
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

// On globalThis: pages and API routes load their own copies of this file, and must agree on whether free use is paused.
const kept = globalThis as { __talkSpending?: { at: number; value: LimitsOverview } | null };
const CACHE_MS = 20_000;

/**
 * Today's and this month's spending against the provider limits. The first time a provider's month passes 50%, 80%
 * or 100% of its limit, one hour spends unusually fast, both together near the month's budget, or OpenAI's credit runs
 * low, the warning is stored and sent to the owner (./alerts.ts).
 */
export async function overview(now = new Date(), fresh = false): Promise<LimitsOverview> {
  const cached = kept.__talkSpending;
  if (!fresh && cached && now.getTime() - cached.at < CACHE_MS) return cached.value;
  const c = caps();
  const credit = c.openaiCredit;
  const [day, month, lastHour, week, sinceCredit] = await Promise.all([
    spendBreakdown(dayStart(now), ownerEmail()),
    spendBreakdown(monthStart(now), ownerEmail()),
    spendBreakdown(new Date(now.getTime() - 3600_000), ownerEmail()),
    spendBreakdown(paceStart(now), ownerEmail()),
    credit ? spendBreakdown(credit.since, ownerEmail()) : null,
  ]);
  const providers = providerTotals(month.byService);
  const hour = providerTotals(lastHour.byService);
  const recent = providerTotals(week.byService);
  const checks: { period: string; kind: string; spent: number; cap: number; send: () => Promise<void> }[] = [];
  for (const provider of ["openai", "azure"] as const) {
    const cap = provider === "openai" ? c.openaiMonthly : c.azureMonthly;
    if (cap <= 0) continue;
    for (const share of c.alertAt) {
      if (providers[provider] >= cap * share) checks.push({ period: monthKey(now), kind: `${provider}-month-${Math.round(share * 100)}`, spent: providers[provider], cap, send: () => sendSpendAlert({ provider, level: share, spent: providers[provider], cap, monthSpent: providers[provider] }) });
    }
    // At most once a day per provider, however long the fast spell lasts.
    if (c.fastHourShare > 0 && hour[provider] >= cap * c.fastHourShare) checks.push({ period: dayKey(now), kind: `${provider}-fast`, spent: hour[provider], cap, send: () => sendSpendAlert({ provider, level: "fast", spent: hour[provider], cap, monthSpent: providers[provider] }) });
  }
  // Everyone's spending counts here, the owner's own recordings included.
  const forChecks = c.budgetMonthly - c.promotionMonthly;
  const { level, projected } = budgetView(now, forChecks, providers.openai + providers.azure, recent.openai + recent.azure);
  if (level) {
    const send = async () => sendBudgetAlert({ level, ...providers, owner: await ownerSpendSince(ownerEmail(), monthStart(now)), projected, budget: c.budgetMonthly, promotion: c.promotionMonthly });
    checks.push({ period: monthKey(now), kind: `budget-${level}`, spent: providers.openai + providers.azure, cap: forChecks, send });
  }
  // Once per top-up: the period is the credit setting, so a new balance can warn again.
  const creditPeriod = credit && `credit ${credit.key}`;
  if (credit && creditPeriod && sinceCredit) {
    const view = creditView(now, credit, providerTotals(sinceCredit.byService).openai, recent.openai, c.openaiOtherDaily);
    if (view.low) checks.push({ period: creditPeriod, kind: "openai-credit-low", spent: credit.usd - view.left, cap: credit.usd, send: () => sendCreditAlert(view) });
  }
  for (const { period, kind, spent, cap, send } of checks) {
    const first = await recordLimitAlert({ period, kind, spent, cap }).catch(() => false);
    if (!first) continue;
    console.warn(`[limits] ALERT ${kind}: $${spent.toFixed(2)} of $${cap.toFixed(2)} (${period})`);
    await send().catch((err) => console.error("[limits] alert not sent:", (err as Error).message));
  }
  const alerts = await listLimitAlerts([dayKey(now), monthKey(now), ...(creditPeriod ? [creditPeriod] : [])]);
  const value: LimitsOverview = { caps: c, today: { free: day.free, guest: day.guest, other: day.other }, month: providers, hour, alerts };
  kept.__talkSpending = { at: now.getTime(), value };
  return value;
}

/** For tests. */
export function resetLimitsCache() {
  kept.__talkSpending = null;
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
