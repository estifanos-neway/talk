#!/usr/bin/env node
/**
 * The nightly email check (end-to-end plan, step 5), run inside staging's web container: a fresh account signs up
 * with an address at the test inbox (Resend's receiving address, `<id>.resend.app`), the real verification email must
 * arrive through Resend, and its link must verify the account. The account is deleted afterwards.
 *
 *   node scripts/email-check.mjs --site http://127.0.0.1:3000 --db "$DATABASE_URL" [--timeout 180]
 *
 * Needs RESEND_INBOX_KEY (a Resend key that can read received mail; the sending key can't) and RESEND_INBOX_DOMAIN
 * (the receiving address's domain). The link in the email names staging's public address; the script opens the same
 * path on --site. Prints one line per step and a last JSON line. Exit 0 passed, 1 failed, 2 bad input, 9 skipped
 * (no inbox set up). Prints no keys and no email contents beyond the subject.
 */
import crypto from "node:crypto";
import postgres from "postgres";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const SITE = (arg("site", "") || "").replace(/\/+$/, "");
const DB = arg("db");
const TIMEOUT_MS = Number(arg("timeout", "180")) * 1000;
const KEY = process.env.RESEND_INBOX_KEY?.trim() ?? "";
const DOMAIN = (process.env.RESEND_INBOX_DOMAIN ?? "").trim().toLowerCase().replace(/^.*@/, "");

if (!KEY || !DOMAIN) {
  console.log("[email-check] no RESEND_INBOX_KEY or RESEND_INBOX_DOMAIN: skipped");
  process.exit(9);
}
if (!/^https?:\/\//.test(SITE) || !DB || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(DOMAIN)) {
  console.log("[email-check] pass --site <address of Talk> and --db <database url>, and set RESEND_INBOX_DOMAIN to a domain");
  process.exit(2);
}

const sql = postgres(DB, { max: 1, onnotice: () => {} });
const address = `nightly-${Date.now().toString(36)}@${DOMAIN}`;
const steps = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const resend = (path) =>
  fetch(`https://api.resend.com${path}`, { headers: { Authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(20_000) }).then(async (r) => {
    const json = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Resend answered ${r.status}${json.message ? `: ${json.message}` : ""}`);
    return json;
  });
let link = null;

async function step(name, fn) {
  const t = Date.now();
  try {
    const detail = await fn();
    steps.push({ name, ok: true, ms: Date.now() - t, ...(detail ? { detail } : {}) });
    console.log(`[email-check] ok    ${name}${detail ? `: ${detail}` : ""} (${Date.now() - t} ms)`);
    return true;
  } catch (err) {
    steps.push({ name, ok: false, ms: Date.now() - t, error: err.message });
    console.log(`[email-check] FAIL  ${name}: ${err.message}`);
    return false;
  }
}

const passed =
  (await step("the test inbox can be read", async () => {
    await resend("/emails/receiving?limit=1");
  })) &&
  (await step("signing up is accepted", async () => {
    const origin = (process.env.BETTER_AUTH_URL || SITE).replace(/\/+$/, "");
    const res = await fetch(`${SITE}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin, "x-captcha-response": "nightly-check" },
      body: JSON.stringify({ email: address, password: crypto.randomBytes(18).toString("base64url"), name: "Nightly check", callbackURL: "/" }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      throw new Error(`sign-up answered ${res.status}${json.message ? `: ${json.message}` : ""}`);
    }
  })) &&
  (await step(`the verification email arrives within ${TIMEOUT_MS / 1000} s`, async () => {
    const started = Date.now();
    for (;;) {
      const list = await resend(`/emails/receiving?limit=10&to=${encodeURIComponent(address)}`);
      const found = list.data?.[0];
      if (found) {
        const email = await resend(`/emails/receiving/${found.id}`);
        const body = `${email.text ?? ""}\n${email.html ?? ""}`;
        const urls = body.match(/https?:\/\/[^\s"'<>]+/g) ?? [];
        link = urls.map((u) => u.replace(/&amp;/g, "&")).find((u) => u.includes("/verify-email")) ?? null;
        if (!link) throw new Error(`the email "${email.subject}" has no verification link`);
        return `"${email.subject}" after ${Math.round((Date.now() - started) / 1000)} s`;
      }
      if (Date.now() - started > TIMEOUT_MS) throw new Error("nothing arrived");
      await sleep(5000);
    }
  })) &&
  (await step("the link verifies the account", async () => {
    const u = new URL(link);
    const res = await fetch(`${SITE}${u.pathname}${u.search}`, { redirect: "manual", signal: AbortSignal.timeout(20_000) });
    if (res.status >= 400) throw new Error(`the link answered ${res.status}`);
    const [row] = await sql`select email_verified from "user" where email = ${address}`;
    if (!row) throw new Error("the account is missing");
    if (!row.email_verified) throw new Error(`the account is not verified (the link answered ${res.status})`);
  }));

await step("the account is deleted", async () => {
  await sql`delete from "user" where email = ${address}`;
});
await sql.end();

const ok = passed && steps.every((s) => s.ok);
console.log(JSON.stringify({ ok, site: SITE, steps }));
process.exit(ok ? 0 : 1);
