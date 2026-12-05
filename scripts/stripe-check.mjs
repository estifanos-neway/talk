#!/usr/bin/env node
/**
 * The nightly payments check (end-to-end plan, step 5), run inside staging's web container against Stripe's TEST
 * mode: the permanent test learner (user id `live-check`) pays for Pro with Stripe's test card, the site applies
 * Stripe's events and the learner is on Pro; a full refund ends Pro again. Everything it made is removed afterwards,
 * in Stripe and in the database. Staging isn't reachable from the internet, so the script hands Stripe's events to
 * /api/stripe/webhook itself, unchanged (signed with STRIPE_WEBHOOK_SECRET when staging has one; otherwise the site
 * fetches each event from Stripe, as it does on the live site).
 *
 *   node scripts/stripe-check.mjs --site http://127.0.0.1:3000 --db "$DATABASE_URL" [--timeout 90]
 *
 * Prints one line per step and a last JSON line. Exit 0 passed, 1 failed, 2 bad input or a live key (refused),
 * 9 no STRIPE_SECRET_KEY (skipped).
 */
import postgres from "postgres";
import Stripe from "stripe";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const SITE = (arg("site", "") || "").replace(/\/+$/, "");
const DB = arg("db");
const TIMEOUT_MS = Number(arg("timeout", "90")) * 1000;
const KEY = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
const HOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";
const USER = "live-check";

if (!KEY) {
  console.log("[stripe-check] no STRIPE_SECRET_KEY: skipped");
  process.exit(9);
}
if (!/^(sk|rk)_test_/.test(KEY)) {
  console.log("[stripe-check] refusing: STRIPE_SECRET_KEY is not a test key");
  process.exit(2);
}
if (!/^https?:\/\//.test(SITE) || !DB) {
  console.log("[stripe-check] pass --site <address of Talk> and --db <database url>");
  process.exit(2);
}

const stripe = new Stripe(KEY);
const sql = postgres(DB, { max: 1, onnotice: () => {} });
const since = Math.floor(Date.now() / 1000) - 5;
const steps = [];
const posted = new Set();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let customerId = null;

async function step(name, fn) {
  const t = Date.now();
  try {
    const detail = await fn();
    steps.push({ name, ok: true, ms: Date.now() - t, ...(detail ? { detail } : {}) });
    console.log(`[stripe-check] ok    ${name}${detail ? `: ${detail}` : ""} (${Date.now() - t} ms)`);
    return true;
  } catch (err) {
    steps.push({ name, ok: false, ms: Date.now() - t, error: err.message });
    console.log(`[stripe-check] FAIL  ${name}: ${err.message}`);
    return false;
  }
}

/** Posts this customer's new Stripe events to the site's webhook, each once. */
async function handOverEvents() {
  const events = await stripe.events.list({ created: { gte: since }, limit: 100 });
  for (const event of [...events.data].reverse()) {
    if (posted.has(event.id)) continue;
    const obj = event.data.object;
    if ((typeof obj.customer === "string" ? obj.customer : obj.customer?.id) !== customerId) continue;
    const payload = JSON.stringify(event);
    const headers = { "content-type": "application/json" };
    if (HOOK_SECRET) headers["stripe-signature"] = stripe.webhooks.generateTestHeaderString({ payload, secret: HOOK_SECRET });
    const res = await fetch(`${SITE}/api/stripe/webhook`, { method: "POST", headers, body: payload, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`the webhook answered ${res.status} to ${event.type}`);
    posted.add(event.id);
  }
}

/**
 * Hands over events until the learner is on Pro (`true`) or not (`false`). Pro counts while its paid period runs: a
 * refund keeps the "pro" row but ends the period at the refund (src/lib/billing/rules.ts).
 */
async function waitForPro(want) {
  const until = Date.now() + TIMEOUT_MS;
  for (;;) {
    await handOverEvents();
    const [row] = await sql`select plan, period_end > now() as running from billing_plan where user_id = ${USER}`;
    const onPro = row?.plan === "pro" && row.running === true;
    if (onPro === want) return;
    if (Date.now() > until) throw new Error(`the learner is ${onPro ? "still" : "not"} on Pro after ${TIMEOUT_MS / 1000} s`);
    await sleep(2000);
  }
}

let pro = null;
const passed =
  (await step("the test learner exists", async () => {
    const [u] = await sql`select id from "user" where id = ${USER}`;
    if (!u) throw new Error("no user live-check on this database (scripts/live-check-account.mjs makes it)");
  })) &&
  (await step("Talk's prices are in Stripe", async () => {
    // The worker creates them when it starts; give a just-started staging a minute.
    const until = Date.now() + 60_000;
    for (;;) {
      const prices = await stripe.prices.list({ lookup_keys: ["talk_pro_monthly", "talk_topup_75"], active: true, limit: 10 });
      pro = prices.data.find((p) => p.lookup_key === "talk_pro_monthly") ?? null;
      if (pro && prices.data.some((p) => p.lookup_key === "talk_topup_75")) return `Pro ${(pro.unit_amount ?? 0) / 100} ${pro.currency}`;
      if (Date.now() > until) throw new Error("talk_pro_monthly or talk_topup_75 is missing");
      await sleep(5000);
    }
  })) &&
  (await step("paying for Pro puts the learner on Pro", async () => {
    // A run that was cut off may have left its customer behind: remove it (deleting a customer cancels its subscriptions).
    const left = await stripe.customers.list({ email: "live-check@talk.test", limit: 20 });
    for (const c of left.data) if (c.metadata?.talk === "nightly-check") await stripe.customers.del(c.id);
    await sql`delete from payments where user_id = ${USER}`;
    await sql`delete from billing_customers where user_id = ${USER}`;
    await sql`delete from billing_plan where user_id = ${USER}`;
    const customer = await stripe.customers.create({ email: "live-check@talk.test", metadata: { userId: USER, talk: "nightly-check" } });
    customerId = customer.id;
    await sql`insert into billing_customers (user_id, customer_id, livemode) values (${USER}, ${customerId}, false)`;
    const pm = await stripe.paymentMethods.attach("pm_card_visa", { customer: customerId });
    await stripe.customers.update(customerId, { invoice_settings: { default_payment_method: pm.id } });
    const sub = await stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: pro.id }],
      metadata: { userId: USER, kind: "pro" },
      payment_behavior: "error_if_incomplete",
    });
    if (sub.status !== "active") throw new Error(`the subscription is ${sub.status}`);
    await waitForPro(true);
    return `subscription ${sub.id}`;
  })) &&
  (await step("a full refund ends Pro", async () => {
    const charges = await stripe.charges.list({ customer: customerId, limit: 1 });
    const charge = charges.data[0];
    if (!charge) throw new Error("no charge to refund");
    await stripe.refunds.create({ charge: charge.id });
    await waitForPro(false);
    const [p] = await sql`select status from payments where user_id = ${USER} order by updated_at desc limit 1`;
    if (p?.status !== "refunded") throw new Error(`the payment is ${p?.status ?? "missing"}, not refunded`);
  }));

// Tidy up whatever happened: no customer left in Stripe, no billing rows for the test learner.
await step("the test payment is removed", async () => {
  if (customerId) {
    const subs = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 10 });
    for (const s of subs.data) if (!["canceled", "incomplete_expired"].includes(s.status)) await stripe.subscriptions.cancel(s.id);
    await stripe.customers.del(customerId);
  }
  await sql`delete from payments where user_id = ${USER}`;
  await sql`delete from billing_plan where user_id = ${USER}`;
  await sql`delete from billing_customers where user_id = ${USER}`;
});
await sql.end();

const ok = passed && steps.every((s) => s.ok);
console.log(JSON.stringify({ ok, site: SITE, steps }));
process.exit(ok ? 0 : 1);
