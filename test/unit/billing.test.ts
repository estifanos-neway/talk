import path from "node:path";
import postgres from "postgres";
import Stripe from "stripe";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { currentSubscription, planFromStripe, refundedSeconds } from "../../src/lib/billing/rules";

const D = (s: string) => new Date(s);

describe("billing rules", () => {
  const sub = (o: Partial<{ id: string; status: string; cancelAtPeriodEnd: boolean; endedAt: Date | null }> = {}) => ({ id: "sub_1", status: "active", cancelAtPeriodEnd: false, endedAt: null, ...o });
  const paid = (o: Partial<{ start: Date; end: Date; refundedAt: Date | null }> = {}) => ({ subscriptionId: "sub_1", start: D("2026-11-01"), end: D("2026-12-01"), refundedAt: null, ...o });

  it("gives Pro for the paid period", () => {
    expect(planFromStripe({ current: sub(), paid: paid(), paidSub: sub() })).toEqual({
      plan: "pro",
      periodStart: D("2026-11-01"),
      periodEnd: D("2026-12-01"),
      subscriptionId: "sub_1",
      status: "active",
      cancelAtPeriodEnd: false,
    });
  });

  it("is free with nothing paid, keeping the subscription's status to show", () => {
    expect(planFromStripe({ current: sub({ status: "incomplete" }), paid: null, paidSub: null })).toMatchObject({ plan: "free", periodEnd: null, status: "incomplete" });
  });

  it("does not extend Pro when a renewal fails", () => {
    const s = planFromStripe({ current: sub({ status: "past_due" }), paid: paid(), paidSub: sub({ status: "past_due" }) });
    expect(s).toMatchObject({ plan: "pro", periodEnd: D("2026-12-01"), status: "past_due" });
  });

  it("ends Pro early on a full refund or an early cancel, never before it started", () => {
    expect(planFromStripe({ current: sub(), paid: paid({ refundedAt: D("2026-11-10") }), paidSub: sub() }).periodEnd).toEqual(D("2026-11-10"));
    const ended = sub({ status: "canceled", endedAt: D("2026-11-20") });
    expect(planFromStripe({ current: ended, paid: paid(), paidSub: ended }).periodEnd).toEqual(D("2026-11-20"));
    expect(planFromStripe({ current: ended, paid: paid({ refundedAt: D("2026-10-01") }), paidSub: ended }).periodEnd).toEqual(D("2026-11-01"));
  });

  it("shows the newest subscription still going", () => {
    const subs = [
      { id: "a", status: "canceled", created: 3 },
      { id: "b", status: "active", created: 2 },
      { id: "c", status: "canceled", created: 1 },
    ];
    expect(currentSubscription(subs)?.id).toBe("b");
    expect(currentSubscription(subs.filter((s) => s.id !== "b"))?.id).toBe("a");
    expect(currentSubscription([])).toBeNull();
  });

  it("takes back the refunded share of a top-up", () => {
    expect(refundedSeconds(4500, 500, 500)).toBe(4500);
    expect(refundedSeconds(4500, 500, 250)).toBe(2250);
    expect(refundedSeconds(4500, 500, 900)).toBe(4500);
    expect(refundedSeconds(4500, 500, 0)).toBe(0);
  });
});

/**
 * The whole payment flow against a real PostgreSQL and a fake Stripe that behaves like the real one for the calls
 * Talk makes. Needs DATABASE_URL (CI sets it); skipped without it. The real Stripe test mode is exercised by
 * scripts/stripe-e2e.mjs on the server.
 */
const BASE = process.env.DATABASE_URL;
const scratch = `talk_billing_${process.pid}_${Date.now()}`;
const urlFor = (db: string) => {
  const u = new URL(BASE!);
  u.pathname = `/${db}`;
  return u.toString();
};

type Billing = typeof import("../../src/lib/billing");
type Limits = typeof import("../../src/lib/limits");
type Db = typeof import("../../src/lib/db");
let billing: Billing;
let limits: Limits;
let db: Db;
let sql: postgres.Sql;
let admin: postgres.Sql;

const DAY = 86400;
const nowSec = () => Math.floor(Date.now() / 1000);

/* eslint-disable @typescript-eslint/no-explicit-any -- the fake mirrors loosely typed Stripe objects */
/** A small in-memory Stripe. */
function fakeStripe() {
  let n = 0;
  const run = Math.random().toString(36).slice(2, 8);
  const id = (p: string) => `${p}_${run}${++n}`;
  const s = {
    customers: [] as { id: string; email: string; metadata: Record<string, string> }[],
    subs: [] as Record<string, any>[],
    invoices: [] as Record<string, any>[],
    sessions: new Map<string, Record<string, any>>(),
    events: new Map<string, Record<string, any>>(),
    canceled: [] as string[],
    createdSessions: [] as Record<string, any>[],
  };
  const api = {
    customers: {
      create: async (p: { email: string; metadata: Record<string, string> }) => {
        const c = { id: id("cus"), ...p };
        s.customers.push(c);
        return c;
      },
      retrieve: async (cid: string) => s.customers.find((c) => c.id === cid),
    },
    products: { create: async () => ({ id: id("prod") }) },
    prices: {
      list: async () => ({ data: [] }),
      create: async (p: Record<string, any>) => ({ id: `price_${p.lookup_key}`, ...p }),
    },
    checkout: {
      sessions: {
        create: async (p: Record<string, any>) => {
          const session = { id: id("cs_test"), url: `https://checkout.stripe.test/${n}`, ...p, livemode: false, created: nowSec() };
          s.createdSessions.push(session);
          s.sessions.set(session.id, session);
          return session;
        },
        retrieve: async (sid: string) => {
          const x = s.sessions.get(sid);
          if (!x) throw new Error("No such session");
          return x;
        },
      },
    },
    subscriptions: {
      list: async (p: { customer: string }) => ({ data: s.subs.filter((x) => x.customer === p.customer) }),
      retrieve: async (sid: string) => s.subs.find((x) => x.id === sid),
      cancel: async (sid: string) => {
        const x = s.subs.find((y) => y.id === sid)!;
        x.status = "canceled";
        x.ended_at = nowSec();
        s.canceled.push(sid);
        return x;
      },
    },
    invoices: {
      list: async (p: { customer: string; status: string }) => ({
        data: s.invoices.filter((x) => x.customer === p.customer && x.status === p.status).sort((a, b) => b.created - a.created),
      }),
      retrieve: async (iid: string) => s.invoices.find((x) => x.id === iid),
    },
    billingPortal: {
      configurations: { list: async () => ({ data: [] }), create: async () => ({ id: "bpc_1" }) },
      sessions: { create: async (p: Record<string, any>) => ({ url: `https://billing.stripe.test/${p.customer}` }) },
    },
    events: {
      retrieve: async (eid: string) => {
        const e = s.events.get(eid);
        if (!e) throw new Error("No such event");
        return e;
      },
    },
    webhooks: new Stripe("sk_test_fake").webhooks,
  };

  /** Stripe's side of paying in Checkout. */
  const pay = {
    subscription(customer: string, userId: string, start = nowSec() - 60) {
      const sub = { id: id("sub"), customer, status: "active", cancel_at_period_end: false, cancel_at: null, ended_at: null, created: start, metadata: { userId } };
      s.subs.push(sub);
      const inv = invoice(customer, sub.id, start, start + 30 * DAY, "paid");
      return { sub, inv };
    },
    topUp(session: Record<string, any>) {
      Object.assign(session, { payment_status: "paid", status: "complete", payment_intent: id("pi"), amount_total: 500, currency: "usd" });
      return session;
    },
  };
  function invoice(customer: string, sub: string, start: number, end: number, status: "paid" | "open") {
    const inv = {
      id: id("in"),
      customer,
      status,
      amount_paid: status === "paid" ? 999 : 0,
      amount_due: 999,
      currency: "usd",
      livemode: false,
      created: start,
      period_start: start,
      period_end: end,
      status_transitions: { paid_at: status === "paid" ? start : null },
      parent: { subscription_details: { subscription: sub } },
      lines: { data: [{ period: { start, end } }] },
      payments: { data: [{ status: status === "paid" ? "paid" : "open", payment: { payment_intent: id("pi") } }] },
    };
    s.invoices.push(inv);
    return inv;
  }
  return { api, s, pay, invoice };
}

const event = (type: string, object: unknown) => ({ id: `evt_${Math.random().toString(36).slice(2)}`, type, data: { object } }) as unknown as Stripe.Event;

async function makeUser(uid: string, opts: { guest?: boolean } = {}) {
  await sql`INSERT INTO "user" (id, name, email, is_anonymous, created_at)
            VALUES (${uid}, ${uid}, ${`${uid}@example.test`}, ${opts.guest ?? false}, ${new Date(Date.now() - 3600_000).toISOString()})`;
}

describe.skipIf(!BASE)("payments on PostgreSQL with a fake Stripe", () => {
  let fake: ReturnType<typeof fakeStripe>;

  beforeAll(async () => {
    admin = postgres(BASE!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${scratch}"`);
    sql = postgres(urlFor(scratch), { max: 2, onnotice: () => {} });
    await migrate(drizzle(sql), { migrationsFolder: path.join(__dirname, "../../drizzle") });
    process.env.DATABASE_URL = urlFor(scratch);
    process.env.TALK_PUBLIC_URL = "https://talk.example.test";
    db = await import("../../src/lib/db");
    limits = await import("../../src/lib/limits");
    billing = await import("../../src/lib/billing");
  });

  beforeEach(async () => {
    fake = fakeStripe();
    const { setStripeForTests } = await import("../../src/lib/billing/stripe");
    setStripeForTests(fake.api);
    delete process.env.STRIPE_WEBHOOK_SECRET;
  });

  afterAll(async () => {
    const { setStripeForTests } = await import("../../src/lib/billing/stripe");
    setStripeForTests(null);
    await db?.closeDb();
    await sql?.end();
    process.env.DATABASE_URL = BASE;
    delete process.env.TALK_PUBLIC_URL;
    await admin.unsafe(`DROP DATABASE IF EXISTS "${scratch}" WITH (FORCE)`);
    await admin.end();
  });

  it("Pro: checkout, then the payment raises the limit to 150 minutes", async () => {
    await makeUser("p1");
    const url = await billing.startCheckout("p1", "pro");
    expect(url).toMatch(/^https:\/\/checkout\.stripe\.test\//);
    const created = fake.s.createdSessions[0];
    expect(created).toMatchObject({ mode: "subscription", client_reference_id: "p1", metadata: { userId: "p1", kind: "pro" }, line_items: [{ price: "price_talk_pro_monthly", quantity: 1 }] });
    expect(created.success_url).toBe("https://talk.example.test/plan/done?session_id={CHECKOUT_SESSION_ID}");
    expect(created.cancel_url).toBe("https://talk.example.test/plan");
    const customer = created.customer as string;
    expect(await db.userForCustomer(customer)).toBe("p1");

    // Stripe takes the money; the person lands on /plan/done before the webhook arrives.
    const { inv } = fake.pay.subscription(customer, "p1");
    Object.assign(created, { status: "complete", payment_status: "paid" });
    expect(await billing.confirmCheckout("p1", created.id)).toEqual({ kind: "pro", paid: true });
    const status = await limits.minutesStatus("p1");
    expect(status.plan).toBe("pro");
    expect(status.planSec).toBe(150 * 60);

    // The webhook arrives later, twice: nothing changes, one payment recorded.
    expect(await billing.handleEvent(event("invoice.paid", inv))).toContain("plan pro");
    await billing.handleEvent(event("invoice.paid", inv));
    const pays = await db.listPayments("p1");
    expect(pays).toHaveLength(1);
    expect(pays[0]).toMatchObject({ kind: "pro", status: "paid", amount: 999, currency: "usd" });
    expect(pays[0].paymentIntent).toMatch(/^pi_/);

    // Asking for Pro again opens the portal instead of a second subscription.
    expect(await billing.startCheckout("p1", "pro")).toBe(`https://billing.stripe.test/${customer}`);
    expect(fake.s.createdSessions).toHaveLength(1);
    expect(fake.s.customers).toHaveLength(1);
  });

  it("top-up: adds 75 minutes once, and a refund takes them back", async () => {
    await makeUser("t1");
    // From a prompt inside a lesson: cancelling returns to the plans, paying lands back in the lesson.
    await billing.startCheckout("t1", "top-up", { back: "/pricing?from=%2Fpath%2Fch-1", next: "/path/ch-1" });
    const session = fake.s.createdSessions[0];
    expect(session).toMatchObject({ mode: "payment", payment_intent_data: { metadata: { userId: "t1", kind: "top-up" } } });
    expect(session.success_url).toBe("https://talk.example.test/plan/done?session_id={CHECKOUT_SESSION_ID}&next=%2Fpath%2Fch-1");
    expect(session.cancel_url).toBe("https://talk.example.test/pricing?from=%2Fpath%2Fch-1");
    const before = await limits.minutesStatus("t1");

    // Not paid yet (a slow payment method): nothing added.
    expect(await billing.handleEvent(event("checkout.session.completed", { ...session, payment_status: "unpaid" }))).toBe("top-up not paid yet");
    fake.pay.topUp(session);
    expect(await billing.handleEvent(event("checkout.session.completed", session))).toBe("top-up added");
    expect(await billing.handleEvent(event("checkout.session.completed", session))).toBe("top-up already added");
    expect((await billing.confirmCheckout("t1", session.id)).paid).toBe(true);
    let after = await limits.minutesStatus("t1");
    expect(after.creditsSec).toBe(75 * 60);
    expect(after.leftSec - before.leftSec).toBe(75 * 60);

    const charge = { id: "ch_1", payment_intent: session.payment_intent, amount: 500, amount_refunded: 250, customer: session.customer };
    expect(await billing.handleEvent(event("charge.refunded", charge))).toBe("top-up minutes taken back");
    expect((await limits.minutesStatus("t1")).creditsSec).toBe(37.5 * 60);
    await billing.handleEvent(event("charge.refunded", { ...charge, amount_refunded: 500 }));
    await billing.handleEvent(event("charge.refunded", { ...charge, amount_refunded: 500 }));
    after = await limits.minutesStatus("t1");
    expect(after.creditsSec).toBe(0);
    expect((await db.listPayments("t1"))[0]).toMatchObject({ status: "refunded", refunded: 500 });
  });

  it("a failed renewal keeps Pro only to the end of the paid month", async () => {
    await makeUser("f1");
    await billing.startCheckout("f1", "pro");
    const customer = fake.s.createdSessions[0].customer;
    const start = nowSec() - 29 * DAY;
    const { sub } = fake.pay.subscription(customer, "f1", start);
    await billing.syncCustomer("f1", customer);

    // Renewal: card declined, Stripe will retry.
    sub.status = "past_due";
    const next = fake.invoice(customer, sub.id, start + 30 * DAY, start + 60 * DAY, "open");
    expect(await billing.handleEvent(event("invoice.payment_failed", next))).toBe("payment failed, plan pro");
    const plan = await db.getBillingPlan("f1");
    expect(plan).toMatchObject({ plan: "pro", status: "past_due" });
    expect(plan!.periodEnd!.getTime()).toBe((start + 30 * DAY) * 1000);
    expect((await db.listPayments("f1")).map((p) => p.status).sort()).toEqual(["failed", "paid"]);
    // Two days later, still unpaid: free again.
    expect((await limits.minutesStatus("f1", new Date((start + 32 * DAY) * 1000))).plan).toBe("free");

    // A retry succeeds: Pro for the new month, and the failed row becomes paid.
    sub.status = "active";
    Object.assign(next, { status: "paid", amount_paid: 999, status_transitions: { paid_at: start + 31 * DAY } });
    next.payments.data[0].status = "paid";
    await billing.handleEvent(event("invoice.paid", next));
    expect((await db.getBillingPlan("f1"))!.periodEnd!.getTime()).toBe((start + 60 * DAY) * 1000);
    expect((await db.listPayments("f1")).map((p) => p.status)).toEqual(["paid", "paid"]);
  });

  it("cancelling keeps Pro to the end of the period; a full refund ends it now", async () => {
    await makeUser("c1");
    await billing.startCheckout("c1", "pro");
    const customer = fake.s.createdSessions[0].customer;
    const { sub, inv } = fake.pay.subscription(customer, "c1");
    await billing.handleEvent(event("invoice.paid", inv));

    sub.cancel_at_period_end = true;
    await billing.handleEvent(event("customer.subscription.updated", sub));
    const plan = await db.getBillingPlan("c1");
    expect(plan).toMatchObject({ plan: "pro", cancelAtPeriodEnd: true });
    expect(plan!.periodEnd!.getTime()).toBe(inv.period_end * 1000);
    expect((await limits.minutesStatus("c1")).plan).toBe("pro");

    // Support refunds the month in full: Pro ends now and the subscription is cancelled so it never charges again.
    const charge = { id: "ch_2", payment_intent: inv.payments.data[0].payment.payment_intent, amount: 999, amount_refunded: 999, customer };
    expect(await billing.handleEvent(event("charge.refunded", charge))).toBe("pro refunded, Pro ended");
    expect(fake.s.canceled).toEqual([sub.id]);
    expect((await db.getBillingPlan("c1"))!.periodEnd!.getTime()).toBeLessThanOrEqual(Date.now());
    expect((await limits.minutesStatus("c1")).plan).toBe("free");
    expect((await db.listPayments("c1"))[0]).toMatchObject({ status: "refunded", refunded: 999 });
  });

  it("ignores customers Talk didn't make and sessions of other people", async () => {
    await makeUser("o1");
    await makeUser("o2");
    expect(await billing.handleEvent(event("invoice.paid", { id: "in_x", customer: "cus_unknown" }))).toBe("ignored: unknown customer");
    expect(await billing.handleEvent(event("charge.refunded", { payment_intent: "pi_unknown", amount_refunded: 1 }))).toBe("ignored: unknown payment");
    expect(await billing.handleEvent(event("payment_intent.created", {}))).toBe("ignored");
    await billing.startCheckout("o1", "top-up");
    const session = fake.pay.topUp(fake.s.createdSessions[0]);
    expect(await billing.confirmCheckout("o2", session.id)).toEqual({ kind: null, paid: false });
    expect((await limits.minutesStatus("o2")).creditsSec).toBe(0);
  });

  it("a tester's code: three free months without a card, then back to free with nothing to chase", async () => {
    await makeUser("q1");
    await billing.startCheckout("q1", "pro");
    const session = fake.s.createdSessions[0];
    expect(session).toMatchObject({ allow_promotion_codes: true, payment_method_collection: "if_required" });
    const customer = session.customer;
    const start = nowSec() - 89 * DAY;
    const { sub, inv } = fake.pay.subscription(customer, "q1", start);
    Object.assign(inv, { amount_paid: 0, amount_due: 0, payments: { data: [] } });
    for (const m of [1, 2]) Object.assign(fake.invoice(customer, sub.id, start + 30 * m * DAY, start + 30 * (m + 1) * DAY, "paid"), { amount_paid: 0, payments: { data: [] } });
    Object.assign(session, { status: "complete", payment_status: "no_payment_required" });
    expect(await billing.confirmCheckout("q1", session.id)).toEqual({ kind: "pro", paid: true });
    expect((await limits.minutesStatus("q1")).planSec).toBe(150 * 60);

    // Month four: the first real invoice has no card to charge.
    sub.status = "past_due";
    const due = fake.invoice(customer, sub.id, start + 90 * DAY, start + 120 * DAY, "open");
    await billing.handleEvent(event("invoice.payment_failed", due));
    expect(fake.s.canceled).toEqual([sub.id]);
    expect(await db.getBillingPlan("q1")).toMatchObject({ status: "canceled" });
    expect((await limits.minutesStatus("q1", new Date((start + 91 * DAY) * 1000))).plan).toBe("free");
  });

  it("asks people without an account to make one first", async () => {
    await makeUser("g1", { guest: true });
    const err = await billing.startCheckout("g1", "top-up").catch((e) => e);
    expect(err).toBeInstanceOf(billing.BillingError);
    expect(err.action).toEqual({ label: "Create a free account", href: "/signup" });
    expect(fake.s.customers).toHaveLength(0);
  });

  it("only takes webhooks that really come from Stripe", async () => {
    const real = event("invoice.paid", { id: "in_1" });
    fake.s.events.set(real.id, real);
    // Without a webhook secret: the event is fetched from Stripe by id.
    expect((await billing.verifyWebhook(JSON.stringify({ id: real.id }), null))?.id).toBe(real.id);
    expect(await billing.verifyWebhook(JSON.stringify({ id: "evt_forged" }), null)).toBeNull();
    expect(await billing.verifyWebhook("not json", null)).toBeNull();
    // With one: the signature decides.
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
    const payload = JSON.stringify(real);
    const header = fake.api.webhooks.generateTestHeaderString({ payload, secret: "whsec_test" });
    expect((await billing.verifyWebhook(payload, header))?.id).toBe(real.id);
    expect(await billing.verifyWebhook(payload, fake.api.webhooks.generateTestHeaderString({ payload, secret: "whsec_other" }))).toBeNull();
    expect(await billing.verifyWebhook(payload, null)).toBeNull();
  });

  it("cancels subscriptions when an account is deleted", async () => {
    await makeUser("d1");
    await billing.startCheckout("d1", "pro");
    const customer = fake.s.createdSessions[0].customer;
    const { sub } = fake.pay.subscription(customer, "d1");
    expect(await billing.cancelBilling("d1")).toBe(1);
    expect(fake.s.canceled).toEqual([sub.id]);
    expect(await billing.cancelBilling("d1")).toBe(0);
  });
});
