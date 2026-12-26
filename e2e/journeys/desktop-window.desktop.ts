import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { desktopKey } from "../lib/desktop";
import { signedInLearner } from "../lib/learner";
import { db, SITE, testEmail } from "../lib/standins";

/**
 * Practising inside the desktop app: the real Electron app opens Talk's own screens, signed in with this computer's
 * key, with the recording line below them. It signs itself in again when the session ends, says so when there is no
 * connection, sends other sites to the browser, and forgets the account on Sign out. Project "desktop-app".
 */
const ROOT = path.resolve(__dirname, "../..");
const DISPLAY = ":96";
/** Where the app's Electron is (its package answers with the path, downloading it first if needed). */
const ELECTRON = createRequire(path.join(ROOT, "desktop/package.json"))("electron") as unknown as string;
let screen: ChildProcess | undefined;
let app: ChildProcess | undefined;
let port = 9340;
let work = "";

test.beforeAll(async () => {
  if (fs.existsSync("/tmp/.X11-unix/X96")) return;
  screen = spawn("Xvfb", [DISPLAY, "-screen", "0", "1400x900x24"], { stdio: "ignore" });
  await expect.poll(() => fs.existsSync("/tmp/.X11-unix/X96")).toBe(true);
});
test.afterEach(async ({}, info) => {
  const log = path.join(work, "talk.log");
  if (fs.existsSync(log)) await info.attach("desktop app log", { path: log, contentType: "text/plain" });
  app?.kill("SIGKILL");
  app = undefined;
});
test.afterAll(() => {
  screen?.kill("SIGTERM");
});

function launch(server: string, key: string) {
  work = fs.mkdtempSync(path.join(os.tmpdir(), "talk-window-"));
  // Links for the browser are noted instead of opened: Electron on Linux hands them to xdg-open.
  fs.writeFileSync(path.join(work, "xdg-open"), `#!/bin/sh\necho "$1" >> "${work}/opened"\n`, { mode: 0o755 });
  port++;
  app = spawn(ELECTRON, [path.join(ROOT, "desktop"), "--no-sandbox", `--remote-debugging-port=${port}`], {
    stdio: "ignore",
    env: { ...process.env, PATH: `${work}:${process.env.PATH}`, DISPLAY, TALK_USER_DATA: work, TALK_SERVER_URL: server, TALK_API_TOKEN: key, TALK_CALL_CONSENT: "1", TALK_DICTATION: "0" },
  });
}

/** What the app has open: its window, the site and the recording settings each count as a page. */
const pages = async (): Promise<{ url: string; webSocketDebuggerUrl: string }[]> =>
  fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).catch(() => []);
const urls = async () => (await pages()).map((p) => p.url);

/** Runs a line of script in the app's page whose address contains `where`; null when it isn't open. */
async function run<T>(where: string, script: string): Promise<T | null> {
  const target = (await pages()).find((p) => p.url.includes(where));
  if (!target) return null;
  return new Promise((resolve) => {
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    const done = (v: T | null) => (clearTimeout(timer), ws.close(), resolve(v));
    const timer = setTimeout(() => done(null), 5000);
    ws.onerror = () => done(null);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: script, returnByValue: true, userGesture: true } }));
    ws.onmessage = (m) => done(JSON.parse(String(m.data)).result?.result?.value ?? null);
  });
}
const words = (where: string) => run<string>(where, "document.body.innerText").then((t) => t ?? "");
const click = (where: string, label: string) =>
  run(where, `[...document.querySelectorAll("button, a")].find((b) => b.checkVisibility() && b.textContent.trim() === ${JSON.stringify(label)}).click()`);

/** The site behind an address that can be switched off, to play a lost connection. */
async function switchable() {
  let on = true;
  const target = new URL(SITE);
  const server = http.createServer((req, res) => {
    if (!on) return void req.socket.destroy();
    const up = http.request({ host: target.hostname, port: target.port, path: req.url, method: req.method, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode!, r.headers);
      r.pipe(res);
    });
    up.on("error", () => res.destroy());
    req.pipe(up);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}`, set: (v: boolean) => (on = v), close: () => server.close() };
}

test("Talk opens inside the desktop app, signed in, and stays that way until Sign out", async ({ page }) => {
  const me = await signedInLearner(page, testEmail("desktop-window"));
  const key = await desktopKey(page);
  const sessions = () => db()`select id from auth_session where user_id = ${me.id} and user_agent like '%TalkDesktop/%'`;

  await test.step("a newcomer lands on the first practice question, with the recording line below", async () => {
    launch(SITE, key);
    await expect.poll(() => words(SITE), { timeout: 30_000 }).toContain("What would you like to");
    expect(await words("app.html")).toContain("Your next call is recorded for you");
    expect(await sessions()).toHaveLength(1);
  });

  await test.step("recording settings open over it and close again", async () => {
    await click("app.html", "Recording settings");
    await expect.poll(() => words("settings.html")).toContain("Record my calls");
    await run("settings.html", `document.getElementById("autoRecord").click()`);
    await expect.poll(() => words("app.html")).toContain("Your calls aren't recorded");
    await click("settings.html", "Done");
    await expect.poll(async () => (await urls()).some((u) => u.includes("settings.html"))).toBe(false);
  });

  await test.step("another site opens in the browser, and Talk stays", async () => {
    await run(SITE, `location.assign("https://example.com/pay")`);
    await expect.poll(() => (fs.existsSync(path.join(work, "opened")) ? fs.readFileSync(path.join(work, "opened"), "utf8").trim() : "")).toBe("https://example.com/pay");
    await expect.poll(() => words(SITE)).toContain("What would you like to");
  });

  await test.step("the session ends: the app signs itself in again", async () => {
    await db()`delete from auth_session where user_id = ${me.id}`;
    await run(SITE, "location.reload()");
    await expect.poll(async () => (await sessions()).length, { timeout: 20_000 }).toBe(1);
    await expect.poll(() => words(SITE), { timeout: 20_000 }).toContain("What would you like to");
  });

  await test.step("Sign out in the site's menu signs the app out", async () => {
    await run(SITE, `(() => { const f = document.createElement("form"); f.method = "post"; f.action = "/api/logout"; document.body.append(f); f.submit(); })()`);
    await expect.poll(() => words("settings.html"), { timeout: 20_000 }).toContain("Sign in with Talk");
    expect((await urls()).some((u) => u.startsWith(SITE))).toBe(false);
    expect(await sessions()).toHaveLength(0);
    expect(JSON.parse(fs.readFileSync(path.join(work, "settings.json"), "utf8")).token).toBe("");
  });
});

test("no connection says so, and Try again brings Talk back; a disconnected computer signs in again", async ({ page }) => {
  const me = await signedInLearner(page, testEmail("desktop-offline"));
  const key = await desktopKey(page);
  const site = await switchable();
  try {
    site.set(false);
    launch(site.url, key);
    await expect.poll(() => words("app.html"), { timeout: 30_000 }).toContain("No connection.");
    site.set(true);
    await click("app.html", "Try again");
    await expect.poll(() => words(site.url), { timeout: 30_000 }).toContain("What would you like to");
    expect(await words("app.html")).not.toContain("No connection.");

    // Disconnected on the Connect page (deleteDesktopKey, test/unit/accounts.test.ts): the key and the window's session stop.
    await db()`delete from auth_session where user_id = ${me.id} and user_agent like '%TalkDesktop/%'`;
    await db()`delete from desktop_keys where user_id = ${me.id}`;
    await run(site.url, "location.reload()");
    await expect.poll(() => words("settings.html"), { timeout: 20_000 }).toContain("Sign in with Talk");
  } finally {
    site.close();
  }
});
