/**
 * The numbers behind Talk's plans and spending caps. Plan sizes come from the owner's pricing decisions
 * (docs/limits.md); spending caps come from the environment so they can be raised without a release.
 */

const MIN = 60;

export const PLAN_SECONDS = {
  /** Free plan, first month after the account was made. */
  freeFirstMonth: 60 * MIN,
  /** Free plan, every month after that. */
  freeMonthly: 15 * MIN,
  /** Pro, per billing period. */
  pro: 150 * MIN,
  /** Without an account: in total, per guest. */
  guest: 5 * MIN,
} as const;

/** A top-up: 75 more minutes (TAL-17 sells it). */
export const TOP_UP_SECONDS = 75 * MIN;

/** Shortest piece worth analysing when a recording is cut to the minutes left. Below this, the limit is reached. */
export const MIN_USEFUL_SECONDS = 5;

const num = (name: string, fallback: number) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v >= 0 && process.env[name] !== "" && process.env[name] !== undefined ? v : fallback;
};

export interface Credit {
  usd: number;
  /** The day the balance was read (UTC). */
  since: Date;
  /** The setting itself: a new top-up is a new value, so it can warn again. */
  key: string;
}

/** Reads "<dollars>@<YYYY-MM-DD>". Anything else is null (with a line in the log when it was set to something). */
export function parseCredit(value: string | undefined): Credit | null {
  const text = value?.trim();
  if (!text) return null;
  const m = /^\$?(\d+(?:\.\d+)?)@(\d{4}-\d{2}-\d{2})$/.exec(text);
  const since = m ? new Date(`${m[2]}T00:00:00Z`) : null;
  if (!m || !since || Number.isNaN(since.getTime())) {
    console.warn('[limits] TALK_OPENAI_CREDIT should look like "5.46@2026-12-25"; no low-credit warning until it does.');
    return null;
  }
  return { usd: Number(m[1]), since, key: `${Number(m[1])}@${m[2]}` };
}

/**
 * Spending settings, in US dollars. The limit on free use as a whole is the month's limit the owner sets at each
 * provider, mirrored here (owner's settings: OpenAI $10, Azure $10 to start). Talk has no daily pool of its own
 * (owner's decision, 1 December 2026): it warns him as the month's spending climbs (./alerts.ts) and pauses free and
 * guest checks only when a provider's month is fully spent. When he raises a limit at a provider, he raises the
 * value here too.
 */
export function caps() {
  return {
    openaiMonthly: num("TALK_OPENAI_MONTHLY_USD", 10),
    azureMonthly: num("TALK_AZURE_MONTHLY_USD", 10),
    /**
     * The owner's budget for a month of Talk, everything included, and the part of it kept for promotion (which Talk
     * can't see). What's left is for Azure and OpenAI together; the owner is told early when it won't be enough
     * (./budget.ts). It stops nothing. 0 turns the warning off.
     */
    budgetMonthly: num("TALK_BUDGET_MONTHLY_USD", 50),
    promotionMonthly: num("TALK_PROMOTION_MONTHLY_USD", 10),
    /** OpenAI's prepaid credit as last read by a person, e.g. "5.46@2026-12-25" (unset: no low-credit warning). */
    openaiCredit: parseCredit(process.env.TALK_OPENAI_CREDIT),
    /** What other projects on the same OpenAI account use of that credit in a day. */
    openaiOtherDaily: num("TALK_OPENAI_OTHER_DAILY_USD", 0),
    /** What one account may cost in one day, by plan. Catches a runaway account long before the plan's minutes. */
    perAccountDaily: {
      guest: num("TALK_GUEST_ACCOUNT_DAILY_USD", 0.4),
      free: num("TALK_FREE_ACCOUNT_DAILY_USD", 1.5),
      pro: num("TALK_PRO_ACCOUNT_DAILY_USD", 4),
    },
    /** Guest minutes per network per day, all guests on it together. */
    guestNetworkDailySeconds: num("TALK_GUEST_NETWORK_DAILY_MIN", 15) * MIN,
    /**
     * Guest minutes per phone (the phone apps' device ID), all guests on it together, in total: the same as one
     * guest's minutes, so deleting and installing the app again doesn't bring new free minutes.
     */
    guestDeviceSeconds: num("TALK_GUEST_DEVICE_MIN", 5) * MIN,
    /** The owner is told when a provider's month reaches each of these shares of its limit. */
    alertAt: [0.5, 0.8, 1] as const,
    /** "Unusually fast": one hour that spends this share of a provider's whole month (36 times the even pace). */
    fastHourShare: num("TALK_FAST_HOUR_SHARE", 0.05),
  };
}

export type Caps = ReturnType<typeof caps>;
