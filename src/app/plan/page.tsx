import { headers } from "next/headers";
import { Suspense } from "react";
import Link from "next/link";
import { checkout, managePayments } from "./actions";
import { billingEnabled, liveMode } from "@/lib/billing";
import { currentAccount, currentUserId } from "@/lib/current-user";
import { getBillingCustomer, getBillingPlan } from "@/lib/db";
import { meterFrom, minutesStatus, minutesView } from "@/lib/limits";
import { isProActive } from "@/lib/limits/periods";
import { minutesLine, renewLine } from "@/lib/limits/words";

export const metadata = { title: "Your plan: Talk" };

/**
 * The person's plan: minutes left, and the two things they can buy (Pro, 75 extra minutes). Paying happens on
 * Stripe's own pages; this page starts it and shows the result. Prices are the owner's (docs/limits.md).
 */
export default function PlanPage({ searchParams }: PageProps<"/plan">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Plan searchParams={searchParams} />
    </Suspense>
  );
}

const NOTICES: Record<string, string> = {
  unavailable: "Payments aren't open yet. Nothing was charged.",
  busy: "That's a lot of tries in a short time. Please wait a few minutes.",
  "no-payments": "There are no payments on this account yet.",
  failed: "Stripe didn't answer just now. Nothing was charged. Please try again in a minute.",
};

const day = (d: Date | string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

async function Plan({ searchParams }: { searchParams: PageProps<"/plan">["searchParams"] }) {
  const params = await searchParams;
  const userId = await currentUserId();
  const [account, status, plan, customer] = await Promise.all([currentAccount(), minutesStatus(userId, new Date(), meterFrom(await headers())), getBillingPlan(userId), getBillingCustomer(userId)]);
  const view = minutesView(status);
  const guest = account?.isGuest ?? view.plan === "guest";
  const pro = isProActive(plan, new Date());
  const open = billingEnabled();
  const canManage = open && !!customer && customer.livemode === liveMode();
  const notice = typeof params.notice === "string" ? NOTICES[params.notice] : null;
  const planLeft = view.planMin === null ? null : Math.max(0, view.planMin - view.usedMin);
  const share = view.planMin ? Math.min(1, (planLeft ?? 0) / view.planMin) : 1;
  const name = view.plan === "pro" ? "Pro" : view.plan === "guest" ? "No account yet" : view.plan === "unlimited" ? "Unlimited" : "Free";

  return (
    <div className="screen flex flex-col gap-8 pt-2 lg:grid lg:grid-cols-[1fr_1.1fr] lg:gap-20 lg:pt-4">
      <div className="flex flex-col gap-6">
        <h1 className="serif text-[clamp(44px,12vw,60px)] lg:text-[84px]">
          <span className="block italic">Your plan.</span>
        </h1>
        {notice && (
          <p className="max-w-sm rounded-[7px] bg-tint px-5 py-4 text-[15px]" role="status">
            {notice}
          </p>
        )}
        <section className="max-w-sm rounded-[10px] border border-line bg-white px-6 py-5" aria-label="Your minutes">
          <p className="text-[13px] tracking-[0.08em] text-muted uppercase">{name}</p>
          <p className="mt-1 text-[40px] leading-none font-semibold tabular-nums">
            {view.leftMin === null ? "No limit" : view.leftMin}
            {view.leftMin !== null && <span className="ml-2 text-[16px] font-normal text-muted">minutes left</span>}
          </p>
          {view.planMin !== null && (
            <div className="mt-4 h-[4px] w-full overflow-hidden rounded-full bg-tint-strong" aria-hidden>
              <div className="h-full rounded-full bg-olive" style={{ width: `${Math.round(share * 100)}%` }} />
            </div>
          )}
          <p className="mt-3 text-[14px] text-muted">{minutesLine(view)}</p>
          {renewLine(view) && !(pro && plan?.cancelAtPeriodEnd) && <p className="text-[14px] text-muted">{renewLine(view)}</p>}
          {pro && plan?.status === "past_due" && (
            <p className="mt-3 text-[14px] text-bad">Your last payment didn&apos;t go through. Update your card to keep Pro after {day(plan.periodEnd!)}.</p>
          )}
          {pro && plan?.cancelAtPeriodEnd && plan.status !== "canceled" && (
            <p className="mt-3 text-[14px]">Pro ends on {day(plan.periodEnd!)}. You can keep it in Manage payments.</p>
          )}
        </section>
        <p className="max-w-sm text-[14px] text-muted">
          Minutes count only your own voice, after silences are cut. Extra minutes never expire and are used after your plan&apos;s minutes.{" "}
          <Link href="/pricing" className="text-ink underline underline-offset-[4px]">
            Compare plans
          </Link>
        </p>
      </div>

      <div className="flex flex-col gap-4 lg:justify-center">
        <Offer
          title="Pro"
          price="$9.99"
          per="a month"
          lines={["150 speaking minutes every month", "About 5 minutes of speaking a day", "Cancel any time; Pro lasts to the end of the month you paid for"]}
        >
          {pro ? (
            <p className="text-[15px] text-muted">You&apos;re on Pro{plan?.periodEnd ? ` until ${day(plan.periodEnd)}` : ""}.</p>
          ) : (
            <>
              <Buy item="pro" label="Get Pro" guest={guest} open={open} />
              {open && !guest && <p className="mt-3 text-[13px] text-muted">Have a code? Add it on the next page.</p>}
            </>
          )}
        </Offer>
        <Offer title="75 extra minutes" price="$5" per="once" lines={["Added the moment you pay", "Never expire", "On top of any plan"]}>
          <Buy item="top-up" label="Add 75 minutes" guest={guest} open={open} />
        </Offer>
        {canManage && (
          <form action={managePayments} className="pt-1">
            <button className="text-[15px] underline underline-offset-[5px]">Manage payments, card and receipts</button>
          </form>
        )}
        {open && !liveMode() && <p className="text-[13px] text-muted">Test mode: use card 4242 4242 4242 4242, any future date and any CVC. No real money moves.</p>}
      </div>
    </div>
  );
}

function Offer({ title, price, per, lines, children }: { title: string; price: string; per: string; lines: string[]; children: React.ReactNode }) {
  return (
    <section className="rounded-[10px] border border-line bg-white px-6 py-5" aria-label={title}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-[20px] font-semibold">{title}</h2>
        <p className="tabular-nums">
          <span className="text-[22px] font-semibold">{price}</span> <span className="text-[14px] text-muted">{per}</span>
        </p>
      </div>
      <ul className="mt-3 flex flex-col gap-1 text-[15px] text-muted">
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <div className="mt-4">{children}</div>
    </section>
  );
}

const button = "inline-block rounded-[7px] bg-ink px-5 py-2.5 text-[15px] font-medium text-white hover:bg-[#41413e]";

function Buy({ item, label, guest, open }: { item: "pro" | "top-up"; label: string; guest: boolean; open: boolean }) {
  if (guest)
    return (
      <Link href="/signup?next=/plan" className={button}>
        Create a free account first
      </Link>
    );
  if (!open) return <p className="text-[15px] text-muted">Payments open soon.</p>;
  return (
    <form action={checkout}>
      <input type="hidden" name="item" value={item} />
      <button className={button}>{label}</button>
    </form>
  );
}
