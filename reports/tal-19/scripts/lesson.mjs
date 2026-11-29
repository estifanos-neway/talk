// Plays "Continue" from Today until it returns to Today (one session). node lesson.mjs <state> <phone|desktop> <prefix> [maxSteps]
import { launch, shot, text, log, sleep, BASE } from "./lib.mjs";
import fs from "node:fs";
import { devices } from "playwright";
const [stateFile, kind, prefix, maxSteps = "40"] = process.argv.slice(2);
const b = await launch();
const opts = kind === "phone" ? devices["Pixel 7"] : { viewport: { width: 1366, height: 860 } };
const c = await b.newContext({ ...opts, storageState: stateFile, permissions: ["microphone"] });
const page = await c.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
const vis = async (re) => { const l = page.getByRole("button", { name: re }).or(page.getByRole("link", { name: re })).first(); return (await l.isVisible().catch(() => false)) && (await l.isEnabled().catch(() => false)) ? l : null; };
const played = new Set();
await page.goto(BASE + "/"); await sleep(2500);
const startText = await text(page);
const cont = (await vis(/^Continue/)) ?? (await vis(/^Talk about something/));
if (!cont) { log("NO CONTINUE on Today"); console.log(startText); process.exit(2); }
await cont.click(); await sleep(2500);
let steps = 0, records = 0, stuck = 0, last = "", waitedReady = 0;
const seen = [];
while (steps < Number(maxSteps) + waitedReady) {
  steps++;
  const url = page.url();
  if (url === BASE + "/" || url.startsWith(BASE + "/?") || url === BASE + "/path" || url.startsWith(BASE + "/path?")) { log("session over at", url.replace(BASE, "") || "/"); break; }
  if (/\/sessions\/[0-9a-f-]{36}/.test(url)) { await sleep(3000); log("session over at", url.replace(BASE, ""), "(recording feedback)"); await shot(page, `${prefix}-feedback`); break; }
  const t = await text(page);
  const head = t.split("\n").slice(0, 3).join(" / ").slice(0, 120);
  seen.push(`${url.replace(BASE, "")} :: ${head}`);
  if (/Getting it ready|Building this chapter/i.test(t) && waitedReady < 36) { waitedReady++; await sleep(5000); continue; }
  if (t === last) stuck++; else stuck = 0;
  last = t;
  if (stuck >= 3) { log("STUCK at", url); console.log(t); await shot(page, `${prefix}-stuck`); break; }
  // Prefer finishing actions, then recording, then moving on.
  let act;
  if ((act = await vis(/^(Back to Today|Back to your path|Done for today|Go to Today|Finish|Done)$/i))) { await act.click(); await sleep(2500); continue; }
  if ((act = await vis(/^(Say it|Start talking|Start recording|Try it|Record)$/i))) {
    await act.click();
    const agree = page.getByRole("button", { name: /I agree/i }).first();
    if (await agree.waitFor({ timeout: 1500 }).then(() => true).catch(() => false)) { await agree.click(); await (await vis(/^(Say it|Start talking|Start recording|Try it|Record)$/i))?.click(); }
    await sleep(/minute|anything you like|Talk about/i.test(t) ? 45000 : 6000);
    const stop = await vis(/^(Finish|Finish recording|Stop recording|Stop|Done)$/i); if (stop) await stop.click();
    records++;
    for (let i = 0; i < 60; i++) { await sleep(2000); if (!(await page.getByLabel("Working").isVisible().catch(() => false)) && !(/Listening|Checking/i.test(await text(page)))) break; }
    continue;
  }
  // "Put it in order": wrong taps only nudge, so tap every piece until all are placed.
  if (/Tap the pieces in order/i.test(t)) {
    for (let round = 0; round < 12; round++) {
      const pieces = page.locator("button.rounded-full.bg-ink.text-left");
      const n = await pieces.count();
      if (!n) break;
      for (let i = n - 1; i >= 0; i--) { await pieces.nth(i).click({ timeout: 2000 }).catch(() => {}); await sleep(350); }
    }
    await sleep(1000);
    const nx = await vis(/^(Next|Continue)$/i); if (nx) { await nx.click(); await sleep(2000); }
    continue;
  }
  // Something to listen to first (Next waits for it)?
  const play = page.getByRole("button", { name: /^Play/i });
  const nPlay = await play.count();
  let didPlay = false;
  for (let i = 0; i < nPlay; i++) { const k = `${url}#${i}`; if (played.has(k)) continue; const p = play.nth(i); if (await p.isVisible().catch(() => false)) { played.add(k); await p.click().catch(() => {}); await sleep(5000); didPlay = true; break; } }
  if (didPlay) continue;
  // A choice to make?
  const radio = page.getByRole("radio");
  if ((await radio.count()) > 0 && !(await page.getByRole("radio", { checked: true }).count())) { await radio.first().click().catch(() => {}); await sleep(1500); continue; }
  if ((act = await vis(/^(Next|Continue|Keep going|Move on for now|Move on|Skip|Got it|I'm done|Next slip|Next step|Carry on)$/i))) { await act.click(); await sleep(2000); continue; }
  if ((act = await vis(/^(Next|Continue|Keep going)/i))) { await act.click(); await sleep(2000); continue; }
  // A choice shown as plain buttons ("Tap one"): take the last (the clearer, longer answer comes last here or is fine either way).
  const choices = page.locator("main button:visible:enabled, button:visible:enabled").filter({ hasNotText: /^(Open menu|Back)$/ });
  const labels = await choices.evaluateAll((els) => els.map((e) => (e.innerText || e.getAttribute("aria-label") || "").trim()));
  const pick = labels.map((l, i) => ({ l, i })).filter(({ l }) => l && !/^(Open menu|Back|Go to step|Play|Stop|Clear voice|Next)/i.test(l));
  const k = `${url}|${head}`;
  if (pick.length && !played.has(k)) { played.add(k); log("choice:", pick.map((p) => p.l.slice(0, 30)).join(" || ")); await choices.nth(pick[pick.length - 1].i).click().catch(() => {}); await sleep(2500); continue; }
  log("NO ACTION at", url); console.log(t); console.log("BUTTONS", await page.$$eval("button", (els) => els.map((e) => `${(e.innerText||"").trim().slice(0,20)}[${e.getAttribute("aria-label")||""}]${e.disabled?"(disabled)":""}`).join(" | "))); await shot(page, `${prefix}-noaction`); break;
}
await shot(page, `${prefix}-end`);
const today = await text(page);
log(`steps ${steps}, recordings ${records}, errors ${errors.length}`);
for (const s of seen) console.log("  ", s);
if (errors.length) console.log("ERRORS", errors.slice(0, 5));
console.log("TODAY:", today.split("\n").slice(0, 12).join(" | "));
await c.storageState({ path: stateFile });
await b.close();
