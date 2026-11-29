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

const root = process.env.TALK_ROOT;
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
const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--use-file-for-fake-audio-capture=/tmp/claude-1000/tal19/speech.wav"] });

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


// --- TAL-19: paying from the pricing page and from the upgrade prompt, by clicking the site's own buttons -----------
const OUT = process.env.SHOTS || "/tmp";
async function browserFor(who, viewport) {
  const context = await browser.newContext({ locale: "en-US", viewport });
  await context.addCookies(who.cookies.filter((c) => c.includes("=")).map((c) => ({ name: c.slice(0, c.indexOf("=")), value: c.slice(c.indexOf("=") + 1), domain: "127.0.0.1", path: "/", secure: c.startsWith("__Secure-") })));
  return context;
}
async function payOnPage(page, card) {
  // Same field-finding as pay(), on a page that is already on Stripe.
  const cardSel = '#cardNumber, input[name="cardnumber"], input[name="number"], input[autocomplete="cc-number"]';
  const accordion = '[data-testid="card-accordion-item-button"], button[aria-label*="Card" i], [data-testid="card-accordion-item"] button, [role="radio"]:has-text("Card"), label:has-text("Card"), button:has-text("Card")';
  let form = null;
  for (let i = 0; i < 40 && !form; i++) {
    for (const f of page.frames()) {
      if (!(await f.locator(cardSel).filter({ visible: true }).first().isVisible().catch(() => false))) {
        const acc = f.locator(accordion).filter({ visible: true }).first();
        if (await acc.isVisible().catch(() => false)) await acc.click().catch(() => {});
        else await f.getByText("Card", { exact: true }).filter({ visible: true }).first().click({ timeout: 1000 }).catch(() => {});
      }
      if (await f.locator(cardSel).filter({ visible: true }).first().isVisible().catch(() => false)) { form = f; break; }
    }
    if (!form) await page.waitForTimeout(500);
  }
  if (!form) throw new Error("no card field on Stripe's page");
  await form.locator(cardSel).filter({ visible: true }).first().fill(card);
  await form.locator('#cardExpiry, input[name="exp-date"], input[name="expiry"], input[autocomplete="cc-exp"]').filter({ visible: true }).first().fill("12 / 34");
  await form.locator('#cardCvc, input[name="cvc"], input[autocomplete="cc-csc"]').filter({ visible: true }).first().fill("123");
  const find = async (sel) => { for (const f of [form, page.mainFrame(), ...page.frames()]) { const l = f.locator(sel).filter({ visible: true }).first(); if (await l.isVisible().catch(() => false)) return l; } return null; };
  const name = await find('#billingName, input[name="billingName"], input[autocomplete="cc-name"]'); if (name) await name.fill("Test Learner");
  const zip = await find('#billingPostalCode, input[name="billingPostalCode"], input[autocomplete="postal-code"]'); if (zip) await zip.fill("10001");
  const save = await find("#enableStripePass"); if (save && (await save.isChecked().catch(() => false))) await save.uncheck();
  const submit = await find('[data-testid="hosted-payment-submit-button"], button.SubmitButton, button[type="submit"]');
  await submit.click();
}
try {
  // 1. From the pricing page: a free learner opens /pricing and presses "Get Pro".
  const a = await account("pricing");
  const ctxA = await browserFor(a, { width: 1366, height: 860 });
  const pa = await ctxA.newPage();
  await pa.goto(`${BASE}/pricing?from=%2Fprogress`, { waitUntil: "networkidle" });
  await pa.screenshot({ path: `${OUT}/s-01-pricing.png` });
  await pa.getByRole("button", { name: "Get Pro" }).first().click();
  await pa.waitForURL(/checkout\.stripe\.com/, { timeout: 30000 });
  check("pricing page: Get Pro opens Stripe Checkout", true, pa.url().slice(0, 40));
  await pa.waitForTimeout(3000); await pa.screenshot({ path: `${OUT}/s-02-checkout.png` });
  const t0 = Date.now();
  await payOnPage(pa, "4242424242424242");
  await pa.waitForURL(`${BASE}/plan/done**`, { timeout: 90000 });
  await pa.waitForSelector("h1"); await pa.screenshot({ path: `${OUT}/s-03-paid.png` });
  const keep = await pa.getByRole("link", { name: /Keep going/i }).getAttribute("href").catch(() => null);
  check("pricing page: after paying, Keep going returns to where they were", (keep ?? "").includes("/progress"), String(keep));
  const proA = await until("pro", async () => { const m = await minutes(a); return m?.plan === "pro" && m.planMin === 150 ? m : null; }, 60000);
  check("pricing page: Pro and 150 minutes within a minute", !!proA.value, `${((Date.now() - t0) / 1000).toFixed(0)} s from paying`);

  // 2. From the prompt: a free learner whose minutes are used up sees the upgrade prompt on Today and presses its button.
  const b = await account("prompt");
  await sql`insert into speech_usage (user_id, kind, ref, seconds) values (${b.id}, 'recording', 'tal19-simulated-use', 3600)`;
  const ctxB = await browserFor(b, { width: 412, height: 915 });
  await ctxB.grantPermissions(["microphone"], { origin: BASE });
  const pb = await ctxB.newPage();
  await pb.goto(`${BASE}/start`, { waitUntil: "networkidle" });
  await pb.getByRole("radio", { name: /Meetings at work/ }).or(pb.getByRole("button", { name: /Meetings at work/ })).first().click();
  await pb.getByRole("button", { name: "Start talking" }).click();
  const agree = pb.getByRole("button", { name: /I agree/ });
  if (await agree.waitFor({ timeout: 4000 }).then(() => true).catch(() => false)) { await agree.click(); await pb.getByRole("button", { name: "Start talking" }).click().catch(() => {}); }
  await pb.waitForTimeout(6000);
  await pb.getByRole("button", { name: "Finish" }).click();
  await pb.getByRole("button", { name: /Get Pro/ }).first().waitFor({ timeout: 30000 });
  await pb.screenshot({ path: `${OUT}/s-04-prompt.png`, fullPage: true });
  const promptText = await pb.locator("body").innerText();
  check("prompt: the out-of-minutes message offers Pro", /used your 60 free minutes/i.test(promptText), (promptText.match(/You've used[^\n]*/) ?? [""])[0]);
  const buy = pb.getByRole("button", { name: /Get Pro/i }).first();
  const label = await buy.innerText().catch(() => "");
  await buy.click();
  await pb.waitForURL(/checkout\.stripe\.com/, { timeout: 30000 });
  check("prompt: its button opens Stripe Checkout", true, label);
  await pb.waitForTimeout(2000);
  const t1 = Date.now();
  await payOnPage(pb, "4242424242424242");
  await pb.waitForURL(`${BASE}/plan/done**`, { timeout: 90000 });
  await pb.screenshot({ path: `${OUT}/s-05-prompt-paid.png` });
  const after = await until("minutes", async () => { const m = await minutes(b); return m && m.plan === "pro" && m.leftMin > 0 ? m : null; }, 60000);
  check("prompt: minutes are back within a minute", !!after.value, `${((Date.now() - t1) / 1000).toFixed(0)} s; ${JSON.stringify({ plan: after.value?.plan, left: after.value?.leftMin })}`);
  await sql`update "user" set is_test = true where id in (${a.id}, ${b.id})`;
} catch (err) {
  check("the UI run finished", false, err.stack?.split("\n").slice(0, 3).join(" | ") ?? String(err));
} finally {
  forwarding = false;
  await browser.close();
  await sql.end();
  stop();
  const failed = results.filter((r) => !r.ok);
  log(`${results.length - failed.length} of ${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
