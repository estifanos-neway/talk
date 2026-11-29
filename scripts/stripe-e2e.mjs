#!/usr/bin/env node
// End-to-end check of Talk's payments against Stripe's TEST mode (TAL-17). Starts its own Talk server on a scratch
// database, signs up a fresh account, pays for Pro and a top-up on Stripe's real Checkout pages (headless Chromium,
// test cards), and checks that each payment, a declined card, the portal, cancelling, refunds and a failed renewal
// (a Stripe test clock) leave the account in the right state.
//
//   node scripts/stripe-e2e.mjs --db postgres://talk:talk@127.0.0.1:55432/talk_e2e [--port 3410] [--keep]
//
// Needs STRIPE_SECRET_KEY (a test key: the script refuses live keys) and a build made with NEXT_DIST_DIR=.next-e2e
// (`NEXT_DIST_DIR=.next-e2e npx next build`). The server gets only the variables listed below, never the rest of the
// caller's environment. Stripe can't reach 127.0.0.1, so the script hands Stripe's events to the server itself: it
// reads them from Stripe's API and posts each one, unchanged, to /api/stripe/webhook, which checks every event with
// Stripe before applying it (as it does on the live site without a webhook secret).
import { spawn, execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import Stripe from "stripe";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const DB = arg("db");
const PORT = Number(arg("port", "3410"));
const BASE = `http://127.0.0.1:${PORT}`;
const KEY = process.env.STRIPE_SECRET_KEY?.trim();
if (!DB) throw new Error("Pass --db <scratch database url>.");
if (!KEY) throw new Error("STRIPE_SECRET_KEY is not set.");
if (!/^(sk|rk)_test_/.test(KEY)) throw new Error("Refusing to run: STRIPE_SECRET_KEY is not a test key.");

const stripe = new Stripe(KEY);
const sql = postgres(DB, { max: 2, onnotice: () => {} });
const started = Math.floor(Date.now() / 1000) - 5;
const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(`[e2e ${new Date().toISOString().slice(11, 19)}]`, ...a);

function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`);
}

async function until(what, fn, timeoutMs = 90_000) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn().catch(() => null);
    if (v) return { value: v, sec: (Date.now() - t0) / 1000 };
    if (Date.now() - t0 > timeoutMs) return { value: null, sec: (Date.now() - t0) / 1000, what };
    await sleep(1000);
  }
}

// --- The Talk server ----------------------------------------------------------------------------------------------

log("Migrating the scratch database");
execFileSync("node", ["scripts/db-migrate.mjs"], { cwd: root, env: { PATH: process.env.PATH, DATABASE_URL: DB }, stdio: "inherit" });
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "talk-e2e-"));
const serverLog = path.join(dataDir, "server.log");
const server = spawn("npx", ["next", "start", "-H", "127.0.0.1", "-p", String(PORT)], {
  cwd: root,
  env: {
    PATH: process.env.PATH,
    HOME: process.env.HOME ?? dataDir,
    NODE_ENV: "production",
    NEXT_DIST_DIR: ".next-e2e",
    DATABASE_URL: DB,
    TALK_DATA_DIR: dataDir,
    BETTER_AUTH_SECRET: crypto.randomBytes(32).toString("hex"),
    BETTER_AUTH_URL: BASE,
    TALK_PUBLIC_URL: BASE,
    STRIPE_SECRET_KEY: KEY,
  },
  stdio: ["ignore", fs.openSync(serverLog, "a"), fs.openSync(serverLog, "a")],
});
const stop = () => server.kill("SIGTERM");
process.on("exit", stop);
if (await fetch(`${BASE}/login`).then(() => true, () => false)) throw new Error(`Something is already listening on ${BASE}.`);
const up = await until("server", async () => (await fetch(`${BASE}/login`)).ok, 60_000);
if (!up.value) {
  console.log(fs.readFileSync(serverLog, "utf8").slice(-3000));
  throw new Error("The Talk server didn't start.");
}
log(`Server up on ${BASE}`);

// --- Stripe's events, handed to the server ------------------------------------------------------------------------

const seen = new Set();
const deliveries = [];
let forwarding = true;
(async function forward() {
  while (forwarding) {
    try {
      const page = await stripe.events.list({ created: { gte: started }, limit: 100 });
      for (const event of page.data.reverse()) {
        if (seen.has(event.id)) continue;
        seen.add(event.id);
        const res = await fetch(`${BASE}/api/stripe/webhook`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(event) });
        deliveries.push({ type: event.type, status: res.status });
      }
    } catch (err) {
      log("event forwarding:", err.message);
    }
    await sleep(1500);
  }
})();

// --- An account ---------------------------------------------------------------------------------------------------

async function account(tag) {
  const email = `e2e-${tag}-${Date.now()}@example.com`;
  const password = crypto.randomBytes(12).toString("hex");
  const headers = { "content-type": "application/json", origin: BASE };
  const up = await fetch(`${BASE}/api/auth/sign-up/email`, { method: "POST", headers, body: JSON.stringify({ email, password, name: tag }) });
  if (!up.ok) throw new Error(`sign-up ${up.status}: ${await up.text()}`);
  await sql`update "user" set email_verified = true where email = ${email}`;
  const res = await fetch(`${BASE}/api/auth/sign-in/email`, { method: "POST", headers, body: JSON.stringify({ email, password }) });
  if (!res.ok) throw new Error(`sign-in ${res.status}: ${await res.text()}`);
  const cookies = res.headers.getSetCookie().map((c) => c.split(";")[0]);
  const [{ id }] = await sql`select id from "user" where email = ${email}`;
  return { id, email, cookie: cookies.join("; "), cookies };
}

const api = async (who, p, body) => {
  const res = await fetch(BASE + p, {
    method: body === undefined ? "GET" : "POST",
    headers: { cookie: who.cookie, "content-type": "application/json", origin: BASE },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
};
const minutes = async (who) => (await api(who, "/api/limits")).json;

// --- Paying on Stripe's Checkout page -----------------------------------------------------------------------------

// Playwright from the project or a global install (NODE_PATH): it's not one of Talk's dependencies.
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();

async function pay(who, url, card, { expectDone = true } = {}) {
  const context = await browser.newContext({ locale: "en-US" });
  await context.addCookies(who.cookies.filter((c) => c.includes("=")).map((c) => ({ name: c.slice(0, c.indexOf("=")), value: c.slice(c.indexOf("=") + 1), domain: "127.0.0.1", path: "/", secure: c.startsWith("__Secure-") })));
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "networkidle" }).catch(() => page.goto(url));
  try {
    // Checkout may draw the payment column in the page or inside an iframe: find the frame that holds the card number
    // and look up every field and the pay button there.
    const accordion = '[data-testid="card-accordion-item-button"], button[aria-label*="Card" i], [data-testid="card-accordion-item"] button, [role="radio"]:has-text("Card"), label:has-text("Card"), button:has-text("Card")';
    const cardSel = '#cardNumber, input[name="cardnumber"], input[name="number"], input[autocomplete="cc-number"]';
    let form = null;
    for (let i = 0; i < 40 && !form; i++) {
      for (const f of page.frames()) {
        // The first match of a selector list can be a hidden element (the real radio input): keep visible ones only.
        if (!(await f.locator(cardSel).filter({ visible: true }).first().isVisible().catch(() => false))) {
          const acc = f.locator(accordion).filter({ visible: true }).first();
          if (await acc.isVisible().catch(() => false)) await acc.click().catch(() => {});
          else await f.getByText("Card", { exact: true }).filter({ visible: true }).first().click({ timeout: 1000 }).catch(() => {});
        }
        if (await f.locator(cardSel).filter({ visible: true }).first().isVisible().catch(() => false)) {
          form = f;
          break;
        }
      }
      if (!form) await page.waitForTimeout(500);
    }
    if (!form) throw new Error("no card field on Stripe's page");
    await form.locator(cardSel).filter({ visible: true }).first().fill(card);
    await form.locator('#cardExpiry, input[name="exp-date"], input[name="expiry"], input[autocomplete="cc-exp"]').filter({ visible: true }).first().fill("12 / 34");
    await form.locator('#cardCvc, input[name="cvc"], input[autocomplete="cc-csc"]').filter({ visible: true }).first().fill("123");
    // Name, postcode, Link and the pay button can sit in the card's frame or in the page around it.
    const find = async (sel) => {
      for (const f of [form, page.mainFrame(), ...page.frames()]) {
        const l = f.locator(sel).filter({ visible: true }).first();
        if (await l.isVisible().catch(() => false)) return l;
      }
      return null;
    };
    const name = await find('#billingName, input[name="billingName"], input[autocomplete="cc-name"]');
    if (name) await name.fill("Test Learner");
    const zip = await find('#billingPostalCode, input[name="billingPostalCode"], input[autocomplete="postal-code"]');
    if (zip) await zip.fill("10001");
    const save = await find("#enableStripePass");
    if (save && (await save.isChecked().catch(() => false))) await save.uncheck();
    const submit = await find('[data-testid="hosted-payment-submit-button"], button.SubmitButton, button[type="submit"]');
    if (!submit) throw new Error("no pay button on Stripe's page");
    await submit.click();
  } catch (e) {
    const shot = `/tmp/stripe-e2e-${Date.now()}.png`;
    await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
    await context.close();
    throw new Error(`${e.message} (screenshot ${shot})`);
  }
  let outcome;
  if (expectDone) {
    await page.waitForURL(`${BASE}/plan/done**`, { timeout: 90_000 });
    await page.waitForSelector("h1");
    outcome = (await page.locator("h1").innerText()).trim();
  } else {
    await page.waitForTimeout(8000);
    // Stripe's error message sits in the payment frame, so read the text of every frame.
    const texts = await Promise.all(page.frames().map((f) => f.locator("body").innerText().catch(() => "")));
    outcome = texts.join("\n").slice(0, 8000);
  }
  await context.close();
  return outcome;
}

// --- The checks ---------------------------------------------------------------------------------------------------

try {
  const me = await account("pro");
  const m0 = await minutes(me);
  check("new account starts on the free plan", m0?.plan === "free" && m0.planMin === 60, JSON.stringify({ plan: m0?.plan, planMin: m0?.planMin }));

  const guestTry = await fetch(`${BASE}/api/billing/checkout`, { method: "POST", headers: { "content-type": "application/json" }, body: '{"item":"pro"}' });
  check("checkout needs a signed-in account", guestTry.status === 401, `status ${guestTry.status}`);

  // Pro
  const proStart = await api(me, "/api/billing/checkout", { item: "pro" });
  check("checkout for Pro gives a Stripe address", proStart.status === 200 && /^https:\/\/checkout\.stripe\.com\//.test(proStart.json?.url ?? ""), `status ${proStart.status}`);
  const t0 = Date.now();
  const proTitle = await pay(me, proStart.json.url, "4242424242424242");
  const m1 = await minutes(me);
  check("after paying, the page says Pro", proTitle === "You're on Pro.", proTitle);
  check("Pro raises the limit to 150 minutes within a minute", m1?.plan === "pro" && m1.planMin === 150 && Date.now() - t0 < 60_000 + 30_000, `${((Date.now() - t0) / 1000).toFixed(1)} s from paying, plan ${m1?.plan}`);
  const again = await api(me, "/api/billing/checkout", { item: "pro" });
  check("asking for Pro again opens the portal, not a second subscription", /^https:\/\/billing\.stripe\.com\//.test(again.json?.url ?? ""), again.json?.url?.slice(0, 40));

  // Top-up
  const before = m1.creditsMin;
  const topStart = await api(me, "/api/billing/checkout", { item: "top-up" });
  const topTitle = await pay(me, topStart.json.url, "4242424242424242");
  const m2 = await minutes(me);
  check("a top-up adds 75 minutes at once", topTitle === "75 minutes added." && m2.creditsMin - before === 75, `${topTitle}; extra ${before} -> ${m2.creditsMin}`);

  // Declined card
  const declineStart = await api(me, "/api/billing/checkout", { item: "top-up" });
  const declined = await pay(me, declineStart.json.url, "4000000000000002", { expectDone: false });
  const m3 = await minutes(me);
  check("a declined card is refused on Stripe's page and adds nothing", /declined/i.test(declined) && m3.creditsMin === m2.creditsMin, `extra ${m3.creditsMin}`);

  // The portal
  const portal = await api(me, "/api/billing/portal", {});
  const portalPage = portal.json?.url ? await fetch(portal.json.url) : null;
  check("the customer portal opens", portal.status === 200 && portalPage?.ok === true, `status ${portal.status}, page ${portalPage?.status}`);

  // Webhooks arrived and were all accepted
  const wh = await until("webhooks", async () => deliveries.some((d) => d.type === "invoice.paid") && deliveries.some((d) => d.type === "checkout.session.completed"));
  const bad = deliveries.filter((d) => d.status !== 200);
  check("Stripe's events reach the webhook and are accepted", !!wh.value && bad.length === 0, `${deliveries.length} events, ${bad.length} refused`);
  const [proPay] = await sql`select status, amount from payments where user_id = ${me.id} and kind = 'pro'`;
  check("the Pro payment is recorded for the admin dashboard", proPay?.status === "paid" && proPay.amount === 999, JSON.stringify(proPay ?? null));

  // Refund the top-up
  const [topPay] = await sql`select payment_intent from payments where user_id = ${me.id} and kind = 'top-up' and status = 'paid'`;
  await stripe.refunds.create({ payment_intent: topPay.payment_intent });
  const refunded = await until("refund", async () => (await minutes(me)).creditsMin === m2.creditsMin - 75);
  check("refunding a top-up takes its 75 minutes back", !!refunded.value, `${refunded.sec.toFixed(0)} s`);

  // Cancel at the end of the period, then keep it again
  const [{ customer_id: customer }] = await sql`select customer_id from billing_customers where user_id = ${me.id}`;
  const [sub] = (await stripe.subscriptions.list({ customer, limit: 1 })).data;
  await stripe.subscriptions.update(sub.id, { cancel_at_period_end: true });
  const cancelling = await until("cancel", async () => (await sql`select cancel_at_period_end from billing_plan where user_id = ${me.id}`)[0]?.cancel_at_period_end === true);
  const stillPro = (await minutes(me)).plan === "pro";
  check("cancelling keeps Pro until the end of the paid month", !!cancelling.value && stillPro, `${cancelling.sec.toFixed(0)} s`);
  await stripe.subscriptions.update(sub.id, { cancel_at_period_end: false });
  const kept = await until("keep", async () => (await sql`select cancel_at_period_end from billing_plan where user_id = ${me.id}`)[0]?.cancel_at_period_end === false);
  check("turning Pro back on is seen", !!kept.value);

  // Full refund of Pro
  const [proRow] = await sql`select payment_intent from payments where user_id = ${me.id} and kind = 'pro'`;
  await stripe.refunds.create({ payment_intent: proRow.payment_intent });
  const ended = await until("pro refund", async () => (await minutes(me)).plan === "free");
  const subAfter = await stripe.subscriptions.retrieve(sub.id);
  check("a full refund of Pro ends Pro and cancels the subscription", !!ended.value && subAfter.status === "canceled", `plan back to free in ${ended.sec.toFixed(0)} s, subscription ${subAfter.status}`);

  // A renewal whose card fails, with a Stripe test clock
  const other = await account("renewal");
  const clock = await stripe.testHelpers.testClocks.create({ frozen_time: Math.floor(Date.now() / 1000), name: "talk-e2e" });
  try {
    const cust = await stripe.customers.create({ email: other.email, test_clock: clock.id, payment_method: "pm_card_visa", invoice_settings: { default_payment_method: "pm_card_visa" }, metadata: { userId: other.id } });
    await sql`insert into billing_customers (user_id, customer_id, livemode) values (${other.id}, ${cust.id}, false)`;
    const prices = await stripe.prices.list({ lookup_keys: ["talk_pro_monthly"], active: true, limit: 1 });
    const sub2 = await stripe.subscriptions.create({ customer: cust.id, items: [{ price: prices.data[0].id }], metadata: { userId: other.id, kind: "pro" } });
    const firstEnd = sub2.items.data[0].current_period_end;
    const pro2 = await until("renewal pro", async () => (await minutes(other)).plan === "pro");
    check("(test clock) the first month is Pro", !!pro2.value);
    const failing = await stripe.paymentMethods.attach("pm_card_chargeCustomerFail", { customer: cust.id });
    await stripe.customers.update(cust.id, { invoice_settings: { default_payment_method: failing.id } });
    await stripe.subscriptions.update(sub2.id, { default_payment_method: failing.id });
    await stripe.testHelpers.testClocks.advance(clock.id, { frozen_time: firstEnd + 2 * 86400 });
    await until("clock", async () => (await stripe.testHelpers.testClocks.retrieve(clock.id)).status === "ready", 120_000);
    const pastDue = await until("past due", async () => {
      const [row] = await sql`select status, period_end from billing_plan where user_id = ${other.id}`;
      return row?.status === "past_due" ? row : null;
    });
    const endOk = pastDue.value && Math.abs(new Date(pastDue.value.period_end).getTime() / 1000 - firstEnd) < 5;
    check("a failed renewal leaves Pro ending with the paid month, marked card failed", !!endOk, JSON.stringify(pastDue.value ?? null));
    const failedRow = await sql`select 1 from payments where user_id = ${other.id} and status = 'failed'`;
    check("the failed payment is recorded", failedRow.length === 1);
  } finally {
    await stripe.testHelpers.testClocks.del(clock.id).catch(() => {});
  }
} catch (err) {
  check("the run finished", false, err.stack?.split("\n").slice(0, 3).join(" | ") ?? String(err));
} finally {
  forwarding = false;
  await browser.close().catch(() => {});
  stop();
  await sql.end();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} checks passed.`);
const errors = fs.readFileSync(serverLog, "utf8").split("\n").filter((l) => /\[billing\].*(failed|error)|Error:/i.test(l));
if (errors.length) console.log("Server errors:\n" + errors.slice(0, 20).join("\n"));
if (!process.argv.includes("--keep")) fs.rmSync(dataDir, { recursive: true, force: true });
process.exit(failed.length ? 1 : 0);
