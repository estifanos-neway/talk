import "server-only";
import { sendEmail } from "../accounts/email";
import { recordLimitAlert } from "../db";
import { providerOutage } from "../jobs/errors";
import { dayKey } from "./periods";

/**
 * Tells the owner about spending: by email to TALK_OWNER_EMAIL, and in Slack when TALK_ALERT_SLACK_WEBHOOK (an
 * incoming-webhook address for #talk-alerts) is set. Called once per warning by overview() in ./index.ts.
 * The messages carry provider names and dollar amounts only, never anything about a learner.
 */
export interface SpendAlert {
  provider: "openai" | "azure";
  /** The share of the month's limit that was passed (0.5, 0.8, 1), or "fast" for an unusually fast hour. */
  level: number | "fast";
  /** What the warning is about: the month so far, or the last hour for "fast". */
  spent: number;
  /** The provider's monthly limit as Talk knows it. */
  cap: number;
  /** The provider's month so far. */
  monthSpent: number;
}

const NAME = { openai: "OpenAI", azure: "Azure Speech" } as const;
const ENV = { openai: "TALK_OPENAI_MONTHLY_USD", azure: "TALK_AZURE_MONTHLY_USD" } as const;
const usd = (v: number) => `$${v.toFixed(2)}`;

/** The words of a warning: a one-line subject and a few plain lines. */
export function spendAlertWords(a: SpendAlert): { subject: string; text: string } {
  const name = NAME[a.provider];
  const raise = `If this is natural growth, raise the monthly limit at ${name} and set ${ENV[a.provider]} on the server to the same number. If it looks wrong, the admin dashboard's Cost page shows who is spending.`;
  if (a.level === "fast") {
    return {
      subject: `Talk: ${name} spending is unusually fast`,
      text: `Talk spent ${usd(a.spent)} on ${name} in the last hour. The limit for the whole month is ${usd(a.cap)}, and ${usd(a.monthSpent)} of it is used so far.\n\n${a.monthSpent >= a.cap ? `Free and guest voice checks are paused until the limit is raised or the month ends. Pro learners carry on.` : "Nothing is stopped."}\n\n${raise}`,
    };
  }
  const pct = Math.round(a.level * 100);
  if (a.level >= 1) {
    return {
      subject: `Talk: ${name} has reached this month's limit`,
      text: `Talk has spent ${usd(a.spent)} on ${name} this month, the full limit of ${usd(a.cap)}.\n\nFree and guest voice checks are paused until the limit is raised or the month ends. Pro learners carry on while ${name} still accepts requests.\n\n${raise}`,
    };
  }
  return {
    subject: `Talk: ${name} is at ${pct}% of this month's limit`,
    text: `Talk has spent ${usd(a.spent)} on ${name} this month, ${pct}% of the ${usd(a.cap)} limit.\n\nNothing is stopped. Free checks pause only at 100%.\n\n${raise}`,
  };
}

export interface BudgetAlert {
  level: "100" | "80" | "pace";
  openai: number;
  azure: number;
  /** The owner's own recordings' part of the two. */
  owner: number;
  projected: number;
  /** The whole month's budget, and the part of it kept for promotion. */
  budget: number;
  promotion: number;
}

/** The words when Azure and OpenAI together near, reach or are on course to pass the month's budget. */
export function budgetAlertWords(a: BudgetAlert): { subject: string; text: string } {
  const spent = a.openai + a.azure;
  const forChecks = a.budget - a.promotion;
  const room = a.promotion > 0 ? `the ${usd(forChecks)} that Talk's ${usd(a.budget)} budget leaves for them (${usd(a.promotion)} is kept for promotion)` : `Talk's ${usd(a.budget)} budget`;
  const subject =
    a.level === "100" ? "Talk: this month's budget for voice and AI checks is spent" : a.level === "80" ? "Talk: 80% of this month's budget for voice and AI checks is spent" : "Talk: this month is on course to pass the budget";
  const course = a.level === "pace" || a.projected > forChecks ? ` At the last week's pace the month ends at about ${usd(a.projected)}.` : "";
  return {
    subject,
    text: `Talk has spent about ${usd(spent)} this month: ${usd(a.azure)} on Azure Speech and ${usd(a.openai)} on OpenAI. That is out of ${room}.${course}\n\n${usd(a.owner)} of it is your own recordings, which have no limit.\n\nThis warning stops nothing. To spend less, record fewer or shorter calls and dictations, or lower TALK_AZURE_MONTHLY_USD, which pauses free and guest checks sooner. To allow more, raise TALK_BUDGET_MONTHLY_USD on the server. The admin dashboard's Cost page shows who is spending.`,
  };
}

/** The words when OpenAI's prepaid credit is estimated to run out soon. */
export function creditAlertWords(a: { left: number; days: number | null }): { subject: string; text: string } {
  const lasts = a.left <= 0 ? "By this estimate it is used up." : a.days === null ? "" : a.days < 1 ? "At the recent pace it lasts less than a day." : `At the recent pace it lasts about ${a.days} day${a.days === 1 ? "" : "s"}.`;
  return {
    subject: "Talk: OpenAI's credit is running low",
    text: `${["About " + usd(a.left) + " of OpenAI credit is left.", lasts, "This is an estimate: OpenAI doesn't let Talk read the balance."].filter(Boolean).join(" ")}\n\nWhen it reaches $0, new recordings wait and lesson tries can't be scored until credit is added.\n\nAdd credit at https://platform.openai.com/settings/organization/billing/, then set TALK_OPENAI_CREDIT on the server to the new balance and date, like 20@2027-01-05, and restart web and worker.`,
  };
}

/** The words when a provider refuses every request (no credits, a dead key) and recordings are waiting for it. */
export function outageAlertWords(provider: SpendAlert["provider"], detail: string): { subject: string; text: string } {
  const name = NAME[provider];
  const fix = provider === "openai" ? "Add credits or check the key at https://platform.openai.com/settings/organization/billing/." : "Check the Azure Speech resource's key and quota in the Azure portal.";
  return {
    subject: `Talk: ${name} is refusing requests, recordings are waiting`,
    text: `${name} answered: "${detail.slice(0, 300)}"\n\nNew recordings are kept and checked automatically once ${name} works again (within 24 hours, after that their audio is deleted). Lesson tries can't be scored meanwhile: learners are told it's paused on Talk's side and that the try wasn't counted. Nobody is told anything went wrong on their side.\n\n${fix}`,
  };
}

/**
 * Tells the owner, once a day per provider, that it refuses requests (no credit, a dead key). Used by the worker when
 * it pauses a recording and by the site when a lesson try or a chapter can't be scored for the same reason. Never throws.
 */
export async function alertOutage(provider: "openai" | "azure", message: string): Promise<void> {
  try {
    const first = await recordLimitAlert({ period: dayKey(new Date()), kind: `${provider}-down`, spent: 0, cap: 0 });
    if (first) await sendOutageAlert(provider, message);
  } catch (err) {
    console.error("[limits] outage alert not sent:", (err as Error).message);
  }
}

/**
 * For work done inside a request (a lesson try, a chapter's exercises, a goal): if the error is a provider refusing
 * every request, the owner is told and the provider is returned, so the page can say the check is paused on Talk's
 * side; otherwise null.
 */
export async function noteIfOutage(err: unknown): Promise<"openai" | "azure" | null> {
  const message = err instanceof Error ? err.message : String(err);
  const provider = providerOutage(message);
  if (provider) await alertOutage(provider, message);
  return provider;
}

export async function sendOutageAlert(provider: SpendAlert["provider"], detail: string): Promise<void> {
  await send(outageAlertWords(provider, detail));
}

export async function sendSpendAlert(a: SpendAlert): Promise<void> {
  await send(spendAlertWords(a));
}

export async function sendBudgetAlert(a: BudgetAlert): Promise<void> {
  await send(budgetAlertWords(a));
}

export async function sendCreditAlert(a: { left: number; days: number | null }): Promise<void> {
  await send(creditAlertWords(a));
}

async function send({ subject, text }: { subject: string; text: string }): Promise<void> {
  const jobs: Promise<unknown>[] = [];
  const to = process.env.TALK_OWNER_EMAIL?.trim();
  if (to) jobs.push(sendEmail({ to, subject, text }));
  const hook = process.env.TALK_ALERT_SLACK_WEBHOOK?.trim();
  if (hook) {
    jobs.push(
      fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: `*${subject}*\n${text}` }), signal: AbortSignal.timeout(10_000) }).then((res) => {
        if (!res.ok) throw new Error(`Slack answered HTTP ${res.status}`);
      }),
    );
  }
  const failed = (await Promise.allSettled(jobs)).filter((r) => r.status === "rejected");
  if (failed.length) throw new Error(`${failed.length} of ${jobs.length} ways failed`);
}
