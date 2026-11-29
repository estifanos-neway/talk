import { chromium, devices } from "playwright";
import { execFileSync } from "node:child_process";
export const OUT = "/home/hermes-admin/projects/talk/reports/tal-19";
export const ENV = process.env.TALK_ENV || "staging";
export const BASE = ENV === "prod" ? "https://talk.estifanos.dev" : "https://staging.talk.estifanos.dev";
const CONTAINER = ENV === "prod" ? "talk-web-1" : "talk-staging-web-1";
export const sql = (q) => execFileSync("/tmp/claude-1000/tal19/psql.sh", [ENV === "prod" ? "prod" : "staging", q]).toString().trim();
export const vlink = (email, id, cb) => execFileSync("/tmp/claude-1000/tal19/vlink.sh", [CONTAINER, email, id, ...(cb ? [cb] : [])]).toString().trim();
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const log = (...a) => console.log(`[${new Date().toISOString().slice(11, 19)}]`, ...a);

export async function launch(wav = "/tmp/claude-1000/tal19/speech.wav") {
  return chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${wav}`, "--autoplay-policy=no-user-gesture-required"] });
}
export async function context(browser, kind) {
  const opts = kind === "phone" ? { ...devices["Pixel 7"] } : { viewport: { width: 1366, height: 860 } };
  const ctx = await browser.newContext({ ...opts, permissions: ["microphone"] });
  await ctx.grantPermissions(["microphone"], { origin: BASE });
  return ctx;
}
export async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false }).catch((e) => log("shot failed", name, e.message));
}
export async function text(page) {
  return (await page.locator("body").innerText().catch(() => "")).replace(/\n{2,}/g, "\n").slice(0, 3000);
}
export async function buttons(page) {
  return page.$$eval("button, a[href]", (els) => els.filter((e) => e.offsetParent !== null).map((e) => `${e.tagName}:${(e.innerText || e.getAttribute("aria-label") || "").trim().slice(0, 40)}${e.getAttribute("href") ? "->" + e.getAttribute("href") : ""}`));
}

/** Email sign-up through the form, then the email link (signed by the server's own secret, as the email would carry). */
export async function signUp(page, email, password = "tal19-proof-pass") {
  await page.goto(`${BASE}/signup`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  const t0 = Date.now();
  await page.getByRole("button", { name: "Make my account" }).click();
  await page.waitForURL(/check-email/, { timeout: 30000 });
  const id = sql(`select id from "user" where email = '${email.toLowerCase()}'`);
  if (!id) throw new Error("no user row after sign-up");
  return { id, t0 };
}
export async function openEmailLink(page, email, id) {
  await page.goto(vlink(email, id));
  await page.waitForLoadState("networkidle").catch(() => {});
}
