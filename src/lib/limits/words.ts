/** How the site and the desktop app say someone's minutes, in one place. Pure: used on the server and in the browser. */

export interface MinutesView {
  plan: "guest" | "free" | "pro" | "unlimited";
  planMin: number | null;
  usedMin: number;
  leftMin: number | null;
  creditsMin: number;
  renews: string | null;
  firstMonth: boolean;
  /** True when nothing worth analysing is left. */
  out: boolean;
}

const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

/** "42 of 60 free minutes left this month", "3 of 5 minutes left without an account", "120 Pro minutes left". */
export function minutesLine(v: MinutesView): string {
  if (v.plan === "unlimited" || v.leftMin === null || v.planMin === null) return "No limit on your minutes";
  const extra = v.creditsMin > 0 ? `, plus ${v.creditsMin} extra` : "";
  const planLeft = Math.max(0, v.planMin - v.usedMin);
  switch (v.plan) {
    case "guest":
      return `${planLeft} of ${v.planMin} minutes left without an account`;
    case "pro":
      return `${planLeft} of ${v.planMin} Pro minutes left${extra}`;
    default:
      return `${planLeft} of ${v.planMin} free minutes left this month${extra}`;
  }
}

/** "New minutes on 12 December", or null. */
export function renewLine(v: MinutesView): string | null {
  if (!v.renews || v.plan === "guest" || v.plan === "unlimited") return null;
  return `New minutes on ${date(v.renews)}`;
}

/** A limit stops scoring, but the learner can still practise their lessons: when scoring is back (ISO), if known. */
export interface Unscored {
  why: "minutes" | "paused" | "daily";
  back: string | null;
}

export const whyUnscored = (u: Unscored): string =>
  u.why === "minutes" ? "Your minutes are used" : u.why === "paused" ? "Free scoring is paused" : "Scoring rests until tomorrow";

/** "Scoring is back on 3 January." */
export const scoringBack = (u: Unscored): string => (u.back ? `Scoring is back on ${date(u.back)}.` : "Scoring is back when you have minutes again.");

export type BuyItem = "pro" | "top-up";

/** The one thing to buy, offered as a button that goes straight to Stripe Checkout. */
export interface Buy {
  item: BuyItem;
  label: string;
}

/**
 * The calm prompt shown when minutes run low or run out: what's happening, when new minutes come, and the one thing to
 * buy. Free accounts are offered Pro; Pro learners the top-up, never Pro again. Null for guests (the account invites
 * cover them), unlimited accounts, and anyone with plenty left.
 */
export interface UpgradeOffer {
  state: "low" | "out";
  title: string;
  message: string;
  buy: Buy;
}

/** Low: a fifth of the plan's minutes or less, and always at least 5 minutes before they run out. */
export function isLow(v: MinutesView): boolean {
  if (v.out || v.leftMin === null || v.planMin === null || (v.plan !== "free" && v.plan !== "pro")) return false;
  return v.leftMin <= Math.max(5, Math.round(v.planMin * 0.2));
}

const TOP_UP: Buy = { item: "top-up", label: "Add 75 minutes" };
const PRO: Buy = { item: "pro", label: "Get Pro" };

export function upgradeOffer(v: MinutesView): UpgradeOffer | null {
  if (v.plan !== "free" && v.plan !== "pro") return null;
  const renew = v.renews ? date(v.renews) : null;
  if (v.out) {
    return v.plan === "pro"
      ? {
          state: "out",
          title: "This month's minutes are used.",
          message: `You can still practise your lessons without a score. ${renew ? `New minutes arrive on ${renew}. ` : ""}You can add 75 minutes now. They never expire.`,
          buy: TOP_UP,
        }
      : {
          state: "out",
          title: "This month's minutes are used.",
          message: `You can still practise your lessons without a score. ${renew ? `15 free minutes come back on ${renew}. ` : ""}Pro gives you 150 minutes every month.`,
          buy: PRO,
        };
  }
  if (!isLow(v)) return null;
  const left = `${v.leftMin} minute${v.leftMin === 1 ? "" : "s"}`;
  return v.plan === "pro"
    ? {
        state: "low",
        title: `${left} left this month.`,
        message: `${renew ? `New minutes arrive on ${renew}. ` : ""}If you need more before then, 75 extra minutes never expire.`,
        buy: TOP_UP,
      }
    : {
        state: "low",
        title: `${left} left this month.`,
        message: `${!renew ? "" : v.firstMonth ? `After ${renew}, free accounts get 15 minutes a month. ` : `15 free minutes come back on ${renew}. `}Pro gives you 150 minutes every month.`,
        buy: PRO,
      };
}
