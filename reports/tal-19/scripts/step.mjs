// node step.mjs <state.json> <phone|desktop> <shotPrefix> action...
// actions: goto:/path  click:Name  record:secs  wait:secs  waitfor:Text  shot:name
import { launch, context, shot, text, buttons, log, sleep, BASE } from "./lib.mjs";
import fs from "node:fs";
const [stateFile, kind, prefix, ...actions] = process.argv.slice(2);
const b = await launch();
const ctx = await (async () => { const c = await context(b, kind); return c; })();
await ctx.close();
const opts = kind === "phone" ? (await import("playwright")).devices["Pixel 7"] : { viewport: { width: 1366, height: 860 } };
const c2 = await b.newContext({ ...opts, storageState: fs.existsSync(stateFile) ? stateFile : undefined, permissions: ["microphone"] });
const page = await c2.newPage();
page.on("pageerror", (e) => log("PAGEERROR", e.message));
const btn = (name) => page.getByRole("button", { name: new RegExp(name, "i") }).or(page.getByRole("link", { name: new RegExp(name, "i") })).or(page.getByRole("radio", { name: new RegExp(name, "i") })).or(page.getByRole("tab", { name: new RegExp(name, "i") })).or(page.getByRole("switch", { name: new RegExp(name, "i") })).first();
let n = 0;
for (const a of actions) {
  const [verb, ...rest] = a.split(":"); const arg = rest.join(":");
  log(">", a);
  try {
    if (verb === "goto") await page.goto(BASE + arg, { waitUntil: "domcontentloaded" });
    else if (verb === "click") await btn(arg).click({ timeout: 15000 });
    else if (verb === "wait") await sleep(Number(arg) * 1000);
    else if (verb === "waitfor") await page.getByText(new RegExp(arg, "i")).first().waitFor({ timeout: 240000 });
    else if (verb === "shot") await shot(page, `${prefix}-${arg}`);
    else if (verb === "record") {
      await btn("Start talking|Start recording|Record|Talk|Say it|Try it").click({ timeout: 15000 });
      const agree = page.getByRole("button", { name: /I agree/i }).first();
      if (await agree.waitFor({ state: "visible", timeout: 3000 }).then(() => true).catch(() => false)) { log("consent dialog"); await shot(page, `${prefix}-consent`); await agree.click(); await btn("Start talking|Start recording|Record").click({ timeout: 5000 }).catch(() => {}); }
      await sleep(Number(arg) * 1000);
      await btn("Finish|Stop|Done").click({ timeout: 10000 });
    }
  } catch (e) { log("ERR", e.message.split("\n")[0]); }
  await sleep(1500);
}
log(page.url());
console.log(await text(page));
console.log((await buttons(page)).join(" | "));
await shot(page, `${prefix}-end`);
await c2.storageState({ path: stateFile });
await b.close();
