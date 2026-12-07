import type { Allowance } from "./periods";

/** What a learner reads when a limit stops them, and where the button goes. No numbers they can't act on. */

export type LimitCode = "minutes" | "guest-network" | "guest-device" | "daily" | "busy";

export interface LimitAction {
  label: string;
  href: string;
  /** On the site, the button goes straight to Stripe Checkout for this; `href` stays as the "see plans" link. */
  buy?: { item: "pro" | "top-up"; label: string };
}

const date = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const mins = (sec: number) => Math.round(sec / 60);

export function minutesMessage(a: Allowance): { message: string; action: LimitAction } {
  switch (a.plan) {
    case "guest":
      return {
        message: `You've used the ${mins(a.seconds)} free minutes you get without an account. Create a free account to get 60 more minutes this month. Everything you've done moves into it.`,
        action: { label: "Create a free account", href: "/signup" },
      };
    case "pro":
      return {
        message: `You've used your ${mins(a.seconds)} Pro minutes for this month.${a.renews ? ` New minutes arrive on ${date(a.renews)}.` : ""} You can add 75 minutes now.`,
        action: { label: "See plans", href: "/pricing", buy: { item: "top-up", label: "Add 75 minutes" } },
      };
    default:
      return {
        message: `You've used your ${mins(a.seconds)} free minutes for this month.${a.renews ? ` 15 more arrive on ${date(a.renews)}.` : ""} Pro gives you 150 minutes a month.`,
        action: { label: "See plans", href: "/pricing", buy: { item: "pro", label: "Get Pro" } },
      };
  }
}

export const MESSAGES = {
  guestNetwork: {
    message: "The free minutes without an account are used up on this network for today. Create a free account to keep going.",
    action: { label: "Create a free account", href: "/signup" },
  },
  guestDevice: {
    message: "The free minutes without an account are used up on this phone. Create a free account to keep going.",
    action: { label: "Create a free account", href: "/signup" },
  },
  daily: { message: "You've practised a lot today. To keep Talk fair for everyone, new checks pause until tomorrow. Your minutes are safe." },
  // A provider's month is fully spent. The owner was told at 50%, 80% and now; no promise of a day we can't keep.
  busy: { message: "Free checks are paused for the moment. We've been told and are looking into it. Your minutes are safe." },
} as const;
