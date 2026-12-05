import { spawn, execSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { go, onScreen, signedInLearner } from "../lib/learner";
import { db, SITE, testEmail } from "../lib/standins";

/**
 * Plan: "Desktop app". The real Electron app on a virtual screen (Xvfb) with virtual sound (PulseAudio): it sees a
 * Google Meet window, records the learner's mic and the call audio as two tracks, uploads when the meeting ends, and
 * the analysis finishes on the test stack. Linux only, with Xvfb, openbox, PulseAudio and xmessage installed and the
 * desktop app's packages in desktop/node_modules. Runs in the project "desktop-app" (E2E_DESKTOP_APP=1).
 */
const ROOT = path.resolve(__dirname, "../..");
const VOICE = path.resolve(__dirname, "../fixtures/voice.wav");
const DISPLAY = ":97";

const sh = (cmd: string) => execSync(cmd, { stdio: "pipe", env: { ...process.env, DISPLAY } }).toString().trim();
const bg: ChildProcess[] = [];
const modules: string[] = [];

test.afterEach(async ({}, info) => {
  const logs = fs.readdirSync(os.tmpdir()).filter((d) => d.startsWith("talk-desktop-")).map((d) => path.join(os.tmpdir(), d, "app.log")).filter((f) => fs.existsSync(f));
  for (const f of logs) await info.attach("desktop app log", { path: f, contentType: "text/plain" });
});

test.afterAll(() => {
  for (const p of bg.reverse()) p.kill("SIGTERM");
  for (const m of modules.reverse()) {
    try {
      sh(`pactl unload-module ${m}`);
    } catch {}
  }
});

function waitForLog(file: string, pattern: RegExp, ms: number): Promise<string> {
  return expect
    .poll(() => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").match(pattern)?.[0] ?? "" : ""), { timeout: ms, message: `app log shows ${pattern}` })
    .not.toBe("")
    .then(() => fs.readFileSync(file, "utf8").match(pattern)![0]);
}

test("the desktop app records a meeting in two tracks, uploads it, and the feedback is ready", async ({ page }) => {
  const me = await signedInLearner(page, testEmail("desktop"));

  let key = "";
  await test.step("make a key for this computer on the Connect page", async () => {
    await go(page, "/connect");
    await page.getByText("Use a key instead").filter({ visible: true }).click();
    await page.getByRole("button", { name: "Make a key" }).click();
    const field = page.locator("code").filter({ hasText: /^talk_\S{20,}$/ }).filter({ visible: true }).first();
    await expect(field).toBeVisible();
    key = (await field.innerText()).trim();
    expect(key).toMatch(/^talk_[A-Za-z0-9_-]{20,}$/);
  });

  await test.step("a virtual screen and sound card", async () => {
    if (!fs.existsSync("/tmp/.X11-unix/X97")) {
      bg.push(spawn("Xvfb", [DISPLAY, "-screen", "0", "1280x800x24"], { stdio: "ignore" }));
      await expect.poll(() => fs.existsSync("/tmp/.X11-unix/X97")).toBe(true);
    }
    bg.push(spawn("openbox", [], { stdio: "ignore", env: { ...process.env, DISPLAY } }));
    try {
      sh("pulseaudio --check");
    } catch {
      sh("pulseaudio --start --exit-idle-time=-1");
    }
    modules.push(sh("pactl load-module module-null-sink sink_name=talk_mic sink_properties=device.description=TalkMic"));
    modules.push(sh("pactl load-module module-null-sink sink_name=talk_call sink_properties=device.description=TalkCall"));
    // Chromium ignores "monitor" sources, so each sink's monitor becomes a regular input.
    modules.push(sh("pactl load-module module-remap-source master=talk_mic.monitor source_name=talk_mic_in source_properties=device.description=TalkMicInput"));
    modules.push(sh("pactl load-module module-remap-source master=talk_call.monitor source_name=talk_call_in source_properties=device.description=TalkCallInput"));
    sh("pactl set-default-source talk_mic_in");
  });

  const work = fs.mkdtempSync(path.join(os.tmpdir(), "talk-desktop-"));
  const log = path.join(work, "app.log");
  await test.step("the app starts, signed in with the key", async () => {
    const out = fs.openSync(log, "a");
    const electron = path.join(ROOT, "desktop/node_modules/.bin/electron");
    bg.push(
      spawn(electron, [".", "--no-sandbox"], {
        cwd: path.join(ROOT, "desktop"),
        stdio: ["ignore", out, out],
        env: {
          ...process.env,
          DISPLAY,
          TALK_TEST: "1",
          TALK_USER_DATA: path.join(work, "userdata"),
          TALK_SERVER_URL: SITE,
          TALK_API_TOKEN: key,
          TALK_CALL_AUDIO_DEVICE: "TalkCallInput",
          TALK_MIN_CALL_SECONDS: "10",
          TALK_CALL_CONSENT: "1",
          TALK_DICTATION: "0",
        },
      }),
    );
    await waitForLog(log, /started \(.*\); server .*/, 30_000);
  });

  await test.step("a Google Meet window opens: recording starts", async () => {
    bg.push(spawn("xmessage", ["-title", "Meet - abc-defg-hij - Google Chrome", "Stand-in meeting"], { stdio: "ignore", env: { ...process.env, DISPLAY } }));
    expect(await waitForLog(log, /recording started \(call audio: (yes|no)\)/, 30_000)).toContain("call audio: yes");
  });

  await test.step("the learner and a colleague talk; the meeting ends; it uploads", async () => {
    const mic = spawn("paplay", ["--device=talk_mic", VOICE], { stdio: "ignore" });
    const call = spawn("paplay", ["--device=talk_call", "--volume=40000", VOICE], { stdio: "ignore" });
    await Promise.all([mic, call].map((p) => new Promise((r) => p.on("exit", r))));
    await new Promise((r) => setTimeout(r, 1500));
    bg.find((p) => p.spawnfile === "xmessage")?.kill("SIGTERM");
    await waitForLog(log, /uploaded, session [0-9a-f-]{36}/, 60_000);
  });

  await test.step("the analysis finishes and the app says so", async () => {
    const id = (await waitForLog(log, /uploaded, session [0-9a-f-]{36}/, 1000)).split(" ").pop()!;
    await waitForLog(log, /analysis ready: \S+/, 120_000);
    const [rec] = await db()`select status, topic, user_id, jsonb_path_query_array(report::jsonb, '$.conversation[*].speaker') as speakers from sessions where id = ${id}`;
    expect(rec.user_id, "the recording is in the learner's account").toBe(me.id);
    expect(rec.status).toBe("done");
    expect(rec.topic ?? "", "the topic comes from the meeting window").toMatch(/abc-defg-hij/);
    expect(rec.speakers, "the learner and the call are separate tracks").toEqual(expect.arrayContaining(["me", "others"]));
    await go(page, `/sessions/${id}`);
    await expect(onScreen(page, "A moment worth", { exact: false })).toBeVisible();
  });
});
