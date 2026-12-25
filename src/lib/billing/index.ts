import "server-only";
import type Stripe from "stripe";
import {
  addMinuteCredits,
  forgetBillingCustomer,
  getBillingCustomer,
  getBillingPlan,
  getLimitUser,
  getPayment,
  paymentByIntent,
  savePayment,
  saveBillingCustomer,
  setBillingPlan,
  setPaymentRefund,
  setRefundedCredits,
  userForCustomer,
} from "../db";
import { TOP_UP_SECONDS } from "../limits/config";
import { isProActive } from "../limits/periods";
import { currentSubscription, planFromStripe, refundedSeconds, type PaidPeriod, type PlanState, type SubState } from "./rules";
import { doneUrl, safePath } from "./paths";
import { liveMode, portalConfiguration, priceFor, siteUrl, stripe, WEBHOOK_PATH, type Item } from "./stripe";

/**
 * Paying for Talk (TAL-17): Pro ($9.99 a month, 150 speaking minutes) and top-ups ($5 for 75 minutes that never
 * expire), through Stripe Checkout, the Stripe customer portal and Stripe's webhook. See docs/billing.md.
 *
 * Stripe is the source of truth. Every webhook about a person's subscription, and the page they come back to after
 * paying, run the same `syncCustomer`, which reads their subscription and newest paid invoice from Stripe and writes
 * the plan (billing_plan). So events can arrive late, twice or out of order and the plan still ends up right, and a
 * payment raises the limit as soon as the person is back on the site. Top-ups are added once per payment
 * (minute_credits, unique by the PaymentIntent id).
 */

export { billingEnabled, CATALOG, ensureStripeSetup, liveMode, type Item } from "./stripe";

/** Something the person can fix or should know, with the one thing to do. */
export class BillingError extends Error {
  constructor(
    message: string,
    readonly action: { label: string; href: string } | null = null,
  ) {
    super(message);
  }
}

const sec = (n: number | null | undefined) => (n ? new Date(n * 1000) : null);
const idOf = (v: string | { id: string } | null | undefined) => (v == null ? null : typeof v === "string" ? v : v.id);

// --- Checkout and portal ------------------------------------------------------------------------------------------


async function customerFor(userId: string, email: string): Promise<string> {
  const live = liveMode();
  const row = await getBillingCustomer(userId);
  if (row && row.livemode === live) return row.customerId;
  if (row) await forgetBillingCustomer(userId, row.customerId); // a test customer, now on live keys (or back)
  const customer = await stripe().customers.create(
    { email, metadata: { userId } },
    { idempotencyKey: `talk-customer-${userId}-${live ? "live" : "test"}` },
  );
  return saveBillingCustomer(userId, customer.id, live);
}

/**
 * Starts paying for an item and returns Stripe Checkout's address to send the person to. Someone already on Pro who
 * asks for Pro gets the portal instead, so nobody pays twice. People without an account are asked to make one first.
 * `back` is the page to return to when they cancel (a path on this site, /plan by default); `next` is the page /plan/done
 * offers after paying, so the learner lands back where they were.
 */
export async function startCheckout(userId: string, item: Item, opts: { back?: string | null; next?: string | null; origin?: string } = {}): Promise<string> {
  const user = await getLimitUser(userId);
  if (!user) throw new Error(`No user ${userId}.`);
  if (user.isAnonymous || !user.email)
    throw new BillingError("Create a free account first. Your minutes and everything you've done move into it.", { label: "Create a free account", href: "/signup" });
  const plan = await getBillingPlan(userId);
  if (item === "pro" && isProActive(plan, new Date()) && plan?.status !== "canceled") return openPortal(userId, opts);

  const base = siteUrl(opts.origin);
  const customer = await customerFor(userId, user.email);
  const price = await priceFor(item);
  const metadata = { userId, kind: item };
  const session = await stripe().checkout.sessions.create({
    mode: item === "pro" ? "subscription" : "payment",
    customer,
    client_reference_id: userId,
    line_items: [{ price, quantity: 1 }],
    // One price everywhere, in dollars: no local-currency conversion (keeps receipts and revenue in one currency).
    adaptive_pricing: { enabled: false },
    metadata,
    // Pro takes a code (the testers' three free months). When nothing is due, Stripe doesn't ask for a card.
    ...(item === "pro" ? { subscription_data: { metadata }, allow_promotion_codes: true, payment_method_collection: "if_required" as const } : { payment_intent_data: { metadata } }),
    success_url: doneUrl(base, opts.next),
    cancel_url: base + safePath(opts.back, "/plan"),
  });
  if (!session.url) throw new Error("Stripe gave no checkout address.");
  return session.url;
}

/** The Stripe customer portal: change card, see receipts, cancel Pro. */
export async function openPortal(userId: string, opts: { back?: string | null; origin?: string } = {}): Promise<string> {
  const row = await getBillingCustomer(userId);
  if (!row || row.livemode !== liveMode()) throw new BillingError("There are no payments on this account yet.", { label: "See plans", href: "/plan" });
  const session = await stripe().billingPortal.sessions.create({
    customer: row.customerId,
    configuration: await portalConfiguration(),
    return_url: siteUrl(opts.origin) + safePath(opts.back, "/plan"),
  });
  return session.url;
}

/**
 * The person is back from Checkout: apply what they paid for now rather than waiting for the webhook. Only for their
 * own session. Returns what it was for.
 */
export async function confirmCheckout(userId: string, sessionId: string): Promise<{ kind: Item | null; paid: boolean }> {
  if (!/^cs_[\w]+$/.test(sessionId)) return { kind: null, paid: false };
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if ((session.metadata?.userId ?? session.client_reference_id) !== userId) return { kind: null, paid: false };
  const kind = session.metadata?.kind === "pro" || session.metadata?.kind === "top-up" ? (session.metadata.kind as Item) : null;
  await onCheckout(session);
  if (kind === "pro") {
    const plan = await getBillingPlan(userId);
    return { kind, paid: isProActive(plan, new Date()) };
  }
  return { kind, paid: session.payment_status === "paid" };
}

// --- Keeping the plan in step with Stripe ---------------------------------------------------------------------------

function subState(s: Stripe.Subscription): SubState {
  return { id: s.id, status: s.status, cancelAtPeriodEnd: s.cancel_at_period_end || !!s.cancel_at, endedAt: sec(s.ended_at) };
}

const subscriptionOf = (inv: Stripe.Invoice) => idOf(inv.parent?.subscription_details?.subscription ?? null);

function invoicePeriod(inv: Stripe.Invoice): { start: Date; end: Date } {
  const line = inv.lines?.data?.find((l) => l.period?.end) ?? null;
  return line ? { start: new Date(line.period.start * 1000), end: new Date(line.period.end * 1000) } : { start: new Date(inv.period_start * 1000), end: new Date(inv.period_end * 1000) };
}

function invoiceIntent(inv: Stripe.Invoice): string | null {
  const paid = inv.payments?.data?.find((p) => p.status === "paid") ?? inv.payments?.data?.[0];
  return idOf(paid?.payment?.payment_intent ?? null);
}

async function recordInvoice(userId: string, inv: Stripe.Invoice, paid: boolean) {
  const period = invoicePeriod(inv);
  await savePayment(userId, {
    id: inv.id!,
    kind: "pro",
    status: paid ? "paid" : "failed",
    amount: paid ? inv.amount_paid : inv.amount_due,
    currency: inv.currency,
    paymentIntent: invoiceIntent(inv),
    livemode: inv.livemode,
    periodStart: period.start,
    periodEnd: period.end,
    at: sec(inv.status_transitions?.paid_at) ?? sec(inv.created) ?? new Date(),
  });
}

/**
 * Reads the person's subscriptions and newest paid Pro invoice from Stripe and writes their plan. Called by every
 * subscription webhook and by the page after Checkout.
 */
export async function syncCustomer(userId: string, customerId: string): Promise<PlanState> {
  const s = stripe();
  const [subs, invoices] = await Promise.all([
    s.subscriptions.list({ customer: customerId, status: "all", limit: 20 }),
    s.invoices.list({ customer: customerId, status: "paid", limit: 10, expand: ["data.payments"] }),
  ]);
  await endFreeMonths(customerId, subs.data, invoices.data);
  const paidInvoice = invoices.data.find((i) => subscriptionOf(i)) ?? null;
  let paid: PaidPeriod | null = null;
  let paidSub: SubState | null = null;
  if (paidInvoice) {
    await recordInvoice(userId, paidInvoice, true);
    const subId = subscriptionOf(paidInvoice)!;
    const sub = subs.data.find((x) => x.id === subId) ?? (await s.subscriptions.retrieve(subId).catch(() => null));
    paidSub = sub ? subState(sub) : null;
    const row = await getPayment(userId, paidInvoice.id!);
    const period = invoicePeriod(paidInvoice);
    paid = { subscriptionId: subId, ...period, refundedAt: row?.status === "refunded" ? row.updatedAt : null };
  }
  const current = currentSubscription(subs.data);
  const state = planFromStripe({ current: current ? subState(current) : null, paid, paidSub });
  const before = await getBillingPlan(userId);
  if (state.plan === "free" && before?.periodEnd) {
    // Nothing paid with this customer (e.g. a first payment that failed): keep an earlier Pro period's dates, which
    // decide when the free month starts again.
    await setBillingPlan(userId, { ...state, periodStart: before.periodStart, periodEnd: before.periodEnd, plan: before.plan === "pro" ? "pro" : "free" });
  } else {
    await setBillingPlan(userId, state);
  }
  return state;
}

/**
 * A tester's free months are over: they never gave a card and never paid, so the first real invoice can't be paid.
 * That isn't a failed payment to chase: the subscription ends and they are back on the free plan. Someone who added a
 * card or has ever paid keeps the normal path (Stripe retries, /plan asks them to update the card).
 */
async function endFreeMonths(customerId: string, subs: Stripe.Subscription[], paidInvoices: Stripe.Invoice[]) {
  const i = subs.findIndex((x) => x.status === "past_due" && !x.default_payment_method && !x.default_source);
  if (i < 0) return;
  const mine = paidInvoices.filter((inv) => subscriptionOf(inv) === subs[i].id);
  if (!mine.length || mine.some((inv) => inv.amount_paid > 0)) return;
  const customer = await stripe().customers.retrieve(customerId);
  if (customer.deleted || customer.invoice_settings?.default_payment_method || customer.default_source) return;
  subs[i] = await stripe().subscriptions.cancel(subs[i].id);
}

async function grantTopUp(userId: string, session: Stripe.Checkout.Session) {
  const intent = idOf(session.payment_intent);
  if (!intent) return false;
  const added = await addMinuteCredits(userId, { seconds: TOP_UP_SECONDS, source: "top-up", ref: intent });
  await savePayment(userId, {
    id: session.id,
    kind: "top-up",
    status: "paid",
    amount: session.amount_total ?? 0,
    currency: session.currency ?? "usd",
    paymentIntent: intent,
    livemode: session.livemode,
    at: sec(session.created) ?? new Date(),
  });
  return added;
}

/**
 * Whose event this is: only customers Talk created and stored. A payment made outside Talk (in the Stripe dashboard)
 * has no stored customer and is ignored.
 */
async function ownerOf(customer: string | null): Promise<string | null> {
  return customer ? userForCustomer(customer) : null;
}

async function onCheckout(session: Stripe.Checkout.Session): Promise<string> {
  const customer = idOf(session.customer);
  const userId = await ownerOf(customer);
  if (!userId || (session.metadata?.userId && session.metadata.userId !== userId)) return "ignored: unknown customer";
  if (session.mode === "payment" && session.metadata?.kind === "top-up") {
    if (session.payment_status !== "paid") return "top-up not paid yet";
    return (await grantTopUp(userId, session)) ? "top-up added" : "top-up already added";
  }
  if (session.mode === "subscription" && customer) {
    const state = await syncCustomer(userId, customer);
    return `plan ${state.plan}`;
  }
  return "ignored";
}

async function onInvoice(inv: Stripe.Invoice, paid: boolean): Promise<string> {
  const customer = idOf(inv.customer);
  const userId = await ownerOf(customer);
  if (!userId || !customer) return "ignored: unknown customer";
  if (!subscriptionOf(inv)) return "ignored: not a subscription invoice";
  const full = inv.payments ? inv : await stripe().invoices.retrieve(inv.id!, { expand: ["payments"] });
  await recordInvoice(userId, full, paid);
  const state = await syncCustomer(userId, customer);
  return `${paid ? "paid" : "payment failed"}, plan ${state.plan}`;
}

async function onRefund(charge: Stripe.Charge): Promise<string> {
  const intent = idOf(charge.payment_intent);
  const payment = intent ? await paymentByIntent(intent) : null;
  if (!payment) return "ignored: unknown payment";
  await setPaymentRefund(payment.userId, payment.id, charge.amount_refunded);
  if (payment.kind === "top-up") {
    await setRefundedCredits(payment.userId, intent!, refundedSeconds(TOP_UP_SECONDS, payment.amount, charge.amount_refunded));
    return "top-up minutes taken back";
  }
  const customer = idOf(charge.customer);
  if (charge.amount_refunded >= payment.amount && customer) {
    // A full refund of a Pro payment ends Pro now, and the subscription with it so the card isn't charged again.
    const plan = await getBillingPlan(payment.userId);
    if (plan?.subscriptionId && plan.status !== "canceled") await stripe().subscriptions.cancel(plan.subscriptionId).catch((e) => console.warn("[billing] cancel after refund:", (e as Error).message));
    const state = await syncCustomer(payment.userId, customer);
    return `pro refunded, Pro ended`;
  }
  return "partial refund recorded";
}

/** Applies one Stripe event. Returns a short note of what it did, for the log. */
export async function handleEvent(event: Stripe.Event): Promise<string> {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      return onCheckout(event.data.object);
    case "invoice.paid":
      return onInvoice(event.data.object, true);
    case "invoice.payment_failed":
      return onInvoice(event.data.object, false);
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object;
      const customer = idOf(sub.customer);
      const userId = await ownerOf(customer);
      if (!userId || !customer) return "ignored: unknown customer";
      const state = await syncCustomer(userId, customer);
      return `plan ${state.plan}`;
    }
    case "charge.refunded":
      return onRefund(event.data.object);
    default:
      return "ignored";
  }
}

/**
 * Checks that a webhook really came from Stripe and returns the event. With STRIPE_WEBHOOK_SECRET, by its signature;
 * without it, by fetching the event from Stripe with our own key (an event id that isn't in our account fails), so
 * the endpoint works the moment the key is set.
 */
export async function verifyWebhook(raw: string, signature: string | null): Promise<Stripe.Event | null> {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (secret) {
    if (!signature) return null;
    try {
      return stripe().webhooks.constructEvent(raw, signature, secret);
    } catch {
      return null;
    }
  }
  let id: unknown;
  try {
    id = (JSON.parse(raw) as { id?: unknown }).id;
  } catch {
    return null;
  }
  if (typeof id !== "string" || !/^evt_\w+$/.test(id)) return null;
  return stripe().events.retrieve(id).catch(() => null);
}

/**
 * Stops paying when an account is deleted: cancels any subscription now, so a deleted account is never charged
 * again. The account deletion flow calls this before removing the rows.
 */
export async function cancelBilling(userId: string): Promise<number> {
  const row = await getBillingCustomer(userId);
  if (!row || row.livemode !== liveMode()) return 0;
  const subs = await stripe().subscriptions.list({ customer: row.customerId, status: "all", limit: 20 });
  let n = 0;
  for (const s of subs.data) {
    if (["canceled", "incomplete_expired"].includes(s.status)) continue;
    await stripe().subscriptions.cancel(s.id);
    n++;
  }
  return n;
}

export { WEBHOOK_PATH };
