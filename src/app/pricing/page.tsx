import { headers } from "next/headers";
import { Suspense } from "react";
import Link from "next/link";
import { BuyButton } from "@/components/buy-button";
import { billingEnabled, CATALOG } from "@/lib/billing";
import { sitePath } from "@/lib/billing/paths";
import { currentAccount, maybeUserId } from "@/lib/current-user";
import { getBillingPlan } from "@/lib/db";
import { meterFrom, minutesStatus, minutesView } from "@/lib/limits";
import { PLAN_SECONDS, TOP_UP_SECONDS } from "@/lib/limits/config";
import { isProActive } from "@/lib/limits/periods";
import { minutesLine, renewLine, type MinutesView } from "@/lib/limits/words";
import { searchable } from "@/lib/public-pages";

export const metadata = searchable({
  path: "/pricing",
  title: "Plans and prices: Talk",
  description: "Every part of Talk is free to start. Plans differ only in speaking minutes: Free, Pro at $9.99 a month, and 75 extra minutes for $5.",
});

/**
 * The pricing page, open to everyone: visitors, people trying Talk without an account, and learners. Free, Pro and the
 * top-up side by side in speaking minutes, then plain answers about what a minute is and what happens when they run out.
 * Buttons depend on who's looking: visitors start free, guests make an account, free learners get Pro, Pro learners add
 * minutes (never Pro again). `?from=` is the page the learner came from; paying brings them back there.
 */
export default function PricingPage({ searchParams }: PageProps<"/pricing">) {
  return (
    <Suspense fallback={<div className="screen" />}>
      <Pricing searchParams={searchParams} />
    </Suspense>
  );
}

const MIN = 60;
const FREE_FIRST = PLAN_SECONDS.freeFirstMonth / MIN;
const FREE_MONTHLY = PLAN_SECONDS.freeMonthly / MIN;
const PRO = PLAN_SECONDS.pro / MIN;
const TOP_UP = TOP_UP_SECONDS / MIN;
const GUEST = PLAN_SECONDS.guest / MIN;
const dollars = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
const day = (d: Date | string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

type Viewer = { kind: "visitor" } | { kind: "guest"; view: MinutesView } | { kind: "free" | "pro" | "unlimited"; view: MinutesView; proUntil: Date | null; ending: boolean };

async function viewer(): Promise<Viewer> {
  const userId = await maybeUserId();
  if (!userId) return { kind: "visitor" };
  const [account, status, plan] = await Promise.all([currentAccount(), minutesStatus(userId, new Date(), meterFrom(await headers())), getBillingPlan(userId)]);
  const view = minutesView(status);
  if (account?.isGuest || view.plan === "guest") return { kind: "guest", view };
  const pro = isProActive(plan, new Date());
  return { kind: view.plan === "unlimited" ? "unlimited" : pro ? "pro" : "free", view, proUntil: pro ? (plan?.periodEnd ?? null) : null, ending: pro && !!plan?.cancelAtPeriodEnd };
}

async function Pricing({ searchParams }: { searchParams: PageProps<"/pricing">["searchParams"] }) {
  const params = await searchParams;
  const from = sitePath(params.from) ?? "/";
  const who = await viewer();
  const open = billingEnabled();
  const signupHref = `/signup?next=${encodeURIComponent("/pricing")}`;

  const freeAction =
    who.kind === "visitor" ? (
      <Primary href="/welcome">Start free</Primary>
    ) : who.kind === "guest" ? (
      <Primary href={signupHref}>Create a free account</Primary>
    ) : who.kind === "free" ? (
      <Current>Your plan</Current>
    ) : null;

  const proAction =
    who.kind === "visitor" || who.kind === "guest" ? (
      <Note>Make a free account first, then upgrade any time.</Note>
    ) : who.kind === "pro" ? (
      <Current>
        Your plan{who.proUntil ? (who.ending ? `, until ${day(who.proUntil)}` : `, renews ${day(who.proUntil)}`) : ""}
      </Current>
    ) : who.kind === "free" ? (
      open ? <BuyButton item="pro" label="Get Pro" from={from} /> : <Note>Payments open soon.</Note>
    ) : null;

  const topUpAction =
    who.kind === "free" || who.kind === "pro" ? (
      open ? <BuyButton item="top-up" label={`Add ${TOP_UP} minutes`} from={from} kind={who.kind === "pro" ? "primary" : "secondary"} /> : <Note>Payments open soon.</Note>
    ) : who.kind === "unlimited" ? null : (
      <Note>For accounts, on any plan.</Note>
    );

  return (
    <div className="flex flex-col gap-10 pt-2 pb-12 lg:gap-14 lg:pt-4">
      <header className="flex flex-col gap-5 lg:grid lg:grid-cols-[1.5fr_1fr] lg:items-end lg:gap-16">
        <h1 className="serif text-[clamp(44px,12vw,60px)] leading-[1.02] lg:text-[76px]">
          <span className="block italic">Every part of Talk,</span>
          <span className="block">free to start.</span>
        </h1>
        <div className="flex flex-col gap-4 lg:pb-3">
          <p className="max-w-[46ch] text-[17px] leading-[1.5]">
            Lessons, practice, recordings and meetings work on every plan. Plans differ only in <b className="font-semibold">speaking minutes</b>: minutes of your own
            voice, after silences are cut.
          </p>
          {"view" in who && <YourMinutes view={who.view} />}
        </div>
      </header>

      <section aria-label="Plans" className="grid gap-4 lg:grid-cols-3 lg:gap-6">
        <Plan
          name="Free"
          price="$0"
          per="for good"
          minutes={
            <>
              {FREE_FIRST}
              <Unit>minutes in your first month</Unit>
            </>
          }
          then={`then ${FREE_MONTHLY} minutes every month`}
          bar={[
            { share: FREE_MONTHLY / PRO, tone: "ink" },
            { share: (FREE_FIRST - FREE_MONTHLY) / PRO, tone: "soft" },
          ]}
          lines={["Every lesson and every feature", "Meetings scored on your voice only", "Minutes come back each month on the day you joined"]}
          current={who.kind === "free"}
          action={freeAction}
        />
        <Plan
          name="Pro"
          price={dollars(CATALOG.pro.amount)}
          per="a month"
          minutes={
            <>
              {PRO}
              <Unit>minutes every month</Unit>
            </>
          }
          then="about 5 minutes of speaking a day"
          bar={[{ share: 1, tone: "olive" }]}
          lines={["Everything in Free, ten times the minutes", "Cancel any time; Pro lasts to the end of the month you paid for", "Unused minutes don't carry over"]}
          current={who.kind === "pro"}
          action={proAction}
        />
        <Plan
          name={`${TOP_UP} extra minutes`}
          price={dollars(CATALOG["top-up"].amount)}
          per="once"
          minutes={
            <>
              +{TOP_UP}
              <Unit>minutes that never expire</Unit>
            </>
          }
          then="on top of Free or Pro"
          bar={[{ share: TOP_UP / PRO, tone: "ink" }]}
          lines={["Added the moment you pay", "Used after your plan's minutes", "Buy as many times as you like"]}
          current={false}
          action={topUpAction}
        />
      </section>

      <section aria-labelledby="faq" className="lg:grid lg:grid-cols-[1fr_1.6fr] lg:gap-16">
        <h2 id="faq" className="serif mb-3 text-[32px] italic lg:text-[44px]">
          Good to know
        </h2>
        <div className="border-t border-line">
          <Question q="What counts as a speaking minute?">
            Only your own voice, once silences are cut. In a meeting, the other people are never counted: Talk records your microphone and the call on
            separate tracks and scores only yours. Reading your results, your path and your recordings never uses minutes.
          </Question>
          <Question q="What happens when my minutes run out?">
            Nothing is lost and nothing stops working except new checks of your voice. You can still open every lesson result, recording and your path. Talk
            tells you the date new minutes arrive, and you can add {TOP_UP} minutes or move to Pro at once. A recording longer than the minutes you have left
            is cut to fit and still checked.
          </Question>
          <Question q="When do free minutes come back?">
            Every month, on the day you made your account. Your first month has {FREE_FIRST} minutes so you can find your level; after that it&apos;s{" "}
            {FREE_MONTHLY} a month, for as long as you like.
          </Question>
          <Question q="Can I try it without an account?">
            Yes. You get {GUEST} minutes to try Talk. When you make a free account, everything you did moves into it and your first month of {FREE_FIRST}{" "}
            minutes starts then.
          </Question>
          <Question q="How do I cancel Pro?">
            Any time, from Your plan. Pro keeps going to the end of the month you paid for, then you&apos;re back on the free plan with all your work. Extra
            minutes you bought stay yours.
          </Question>
          <Question q="How do I pay?">
            By card, through Stripe. Talk never sees your card number. Prices are in US dollars; your bank may convert them.
          </Question>
        </div>
      </section>

      {who.kind !== "visitor" && who.kind !== "guest" && (
        <p className="text-[15px]">
          <Link href="/plan" className="underline underline-offset-[5px]">
            Your plan, payments and receipts
          </Link>
        </p>
      )}
    </div>
  );
}

/** Signed in: what they have now, in one line, with a thin bar. */
function YourMinutes({ view }: { view: MinutesView }) {
  if (view.planMin === null) return <p className="text-[15px] text-muted">Your account has no limit on minutes.</p>;
  const planLeft = Math.max(0, view.planMin - view.usedMin);
  const share = view.planMin > 0 ? Math.min(1, planLeft / view.planMin) : 0;
  const renew = renewLine(view);
  return (
    <div className="max-w-[360px]" aria-label="Your minutes">
      <div className="h-[3px] w-full overflow-hidden rounded-full bg-tint-strong" aria-hidden>
        <div className="h-full rounded-full bg-ink" style={{ width: `${Math.round(share * 100)}%` }} />
      </div>
      <p className="mt-2 text-[14px] text-muted tabular-nums">
        You have {minutesLine(view).replace(/^No limit.*/, "no limit")}
        {renew ? `. ${renew}.` : "."}
      </p>
    </div>
  );
}

type Segment = { share: number; tone: "ink" | "soft" | "olive" };

function Plan({
  name,
  price,
  per,
  minutes,
  then,
  bar,
  lines,
  current,
  action,
}: {
  name: string;
  price: string;
  per: string;
  minutes: React.ReactNode;
  then: string;
  bar: Segment[];
  lines: string[];
  current: boolean;
  action: React.ReactNode;
}) {
  return (
    <article
      aria-label={name}
      className={`flex flex-col rounded-[14px] bg-white px-5 py-5 lg:px-7 lg:py-7 ${current ? "shadow-[inset_0_0_0_1.5px_var(--ink)]" : "border border-line"}`}
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-[19px] font-semibold tracking-[-0.01em]">{name}</h2>
        <p className="tabular-nums">
          <span className="text-[22px] font-semibold">{price}</span> <span className="text-[14px] text-muted">{per}</span>
        </p>
      </div>
      <p className="serif mt-4 text-[44px] leading-none tabular-nums lg:text-[56px]">{minutes}</p>
      {/* Every plan's month on the same scale (Pro's 150 minutes is the full width), so the difference is visible. */}
      <div className="mt-4 flex h-[6px] w-full overflow-hidden rounded-full bg-tint" aria-hidden>
        {bar.map((s, i) => (
          <div
            key={i}
            className={`h-full ${s.tone === "olive" ? "bg-olive" : s.tone === "ink" ? "bg-ink" : "bg-[#b9b6ae]"}`}
            style={{ width: `${Math.round(s.share * 100)}%` }}
          />
        ))}
      </div>
      <p className="mt-2 text-[14px] text-muted">{then}</p>
      <ul className="mt-4 flex flex-col gap-1.5 border-t border-line pt-4 text-[15px]">
        {lines.map((l) => (
          <li key={l} className="flex gap-2.5">
            <svg width="14" height="14" viewBox="0 0 24 24" className="mt-[5px] flex-none fill-none stroke-ink stroke-[2.4]" aria-hidden>
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
            <span>{l}</span>
          </li>
        ))}
      </ul>
      {action && <div className="mt-auto pt-5">{action}</div>}
    </article>
  );
}

function Unit({ children }: { children: React.ReactNode }) {
  return <span className="mt-1.5 block font-sans text-[15px] tracking-normal text-muted">{children}</span>;
}

function Primary({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 w-full items-center justify-center rounded-[7px] bg-ink px-5 py-2.5 text-[15px] font-medium text-white hover:bg-[#41413e] sm:w-auto">
      {children}
    </Link>
  );
}

function Current({ children }: { children: React.ReactNode }) {
  return <p className="text-[15px] font-medium">{children}</p>;
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-[14px] text-muted">{children}</p>;
}

function Question({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details className="group border-b border-line">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[17px] [&::-webkit-details-marker]:hidden">
        {q}
        <svg width="14" height="14" viewBox="0 0 14 14" className="flex-none fill-none stroke-ink stroke-[1.6] transition-transform group-open:rotate-45" aria-hidden>
          <path d="M7 1v12M1 7h12" />
        </svg>
      </summary>
      <p className="max-w-[62ch] pb-5 text-[15px] leading-[1.55] text-muted">{children}</p>
    </details>
  );
}
