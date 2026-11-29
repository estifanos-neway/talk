// Visits the learner's main pages, reports errors and dead ends, saves screenshots. node pages.mjs <state> <kind> <prefix>
import { launch, shot, text, log, sleep, BASE } from "./lib.mjs";
import { devices } from "playwright";
const [stateFile, kind, prefix] = process.argv.slice(2);
const b = await launch();
const c = await b.newContext({ ...(kind === "phone" ? devices["Pixel 7"] : { viewport: { width: 1366, height: 860 } }), storageState: stateFile });
const page = await c.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror ${e.message}`));
page.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
const out = {};
for (const p of ["/", "/path", "/issues", "/progress", "/sessions", "/plan", "/settings"]) {
  const res = await page.goto(BASE + p, { waitUntil: "domcontentloaded" }).catch((e) => ({ status: () => e.message }));
  await sleep(2500);
  const t = await text(page);
  const links = await page.$$eval("a[href], button", (els) => els.filter((e) => e.offsetParent !== null).length);
  out[p] = { status: res?.status?.(), url: page.url().replace(BASE, ""), links, head: t.split("\n").slice(0, 6).join(" | ").slice(0, 220) };
  await shot(page, `${prefix}${p === "/" ? "-today" : p.replace(/\//g, "-")}`);
}
console.log(JSON.stringify(out, null, 1));
console.log("ERRORS", JSON.stringify(errors));
await c.storageState({ path: stateFile });
await b.close();
