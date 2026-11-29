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

/**
 * Spending caps, in US dollars. The providers' own monthly limits are the hard stop (owner's settings: OpenAI $10,
 * Azure $10 to start). Talk's daily caps sit under them so free use can't spend a month's budget in a day:
 * by default free accounts together may spend 45% of a day's share, guests together 15%, and the rest is left for
 * Pro and the owner. Raising a provider limit is spending money, so the owner raises these env values with it.
 */
export function caps() {
  const openaiMonthly = num("TALK_OPENAI_MONTHLY_USD", 10);
  const azureMonthly = num("TALK_AZURE_MONTHLY_USD", 10);
  const daily = (openaiMonthly + azureMonthly) / 30;
  return {
    openaiMonthly,
    azureMonthly,
    /** What all free accounts together may cost in one day (UTC). */
    freeDaily: num("TALK_FREE_DAILY_CAP_USD", round(daily * 0.45)),
    /** What all guests together may cost in one day (UTC). */
    guestDaily: num("TALK_GUEST_DAILY_CAP_USD", round(daily * 0.15)),
    /** What one account may cost in one day, by plan. Catches a runaway account long before the plan's minutes. */
    perAccountDaily: {
      guest: num("TALK_GUEST_ACCOUNT_DAILY_USD", 0.4),
      free: num("TALK_FREE_ACCOUNT_DAILY_USD", 1.5),
      pro: num("TALK_PRO_ACCOUNT_DAILY_USD", 4),
    },
    /** Guest minutes per network per day, all guests on it together. */
    guestNetworkDailySeconds: num("TALK_GUEST_NETWORK_DAILY_MIN", 15) * MIN,
    /** Warn at this share of a cap. */
    warnAt: 0.8,
    /** Stop free and guest analysis when a provider's month reaches this share, so paying people keep working. */
    providerStopAt: 0.95,
  };
}

export type Caps = ReturnType<typeof caps>;

const round = (v: number) => Math.round(v * 100) / 100;
