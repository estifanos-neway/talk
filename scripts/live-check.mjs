#!/usr/bin/env node
/**
 * The live check (end-to-end plan, step 5): a permanent test learner sends one short recording to a running Talk and
 * must get feedback within a time limit, the way the desktop app does (its key, POST /api/sessions). Then the recording
 * is deleted so the test learner stays tidy. Used by the deploy script after the switch (failure means roll back), by
 * the staging rehearsal before it, and by the nightly run with the real services.
 *
 *   TALK_LIVE_CHECK_KEY=talk_... node scripts/live-check.mjs --site http://127.0.0.1:3010 [--timeout 120]
 *       [--audio e2e/fixtures/live-check.wav] [--db postgres://...] [--expect onboarding,numbers]
 *
 * --db with --expect also reads the finished report and checks the transcript has those words (real speech only).
 * Prints one line per step and a last JSON line; exit 0 when everything passed, 1 when something failed, 2 for bad
 * input. Never prints the key.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const SITE = (arg("site", process.env.TALK_SITE_URL) || "").replace(/\/+$/, "");
const KEY = (process.env.TALK_LIVE_CHECK_KEY || "").trim();
const TIMEOUT_SEC = Number(arg("timeout", "120"));
const AUDIO = path.resolve(root, arg("audio", "e2e/fixtures/live-check.wav"));
const DB = arg("db");
const EXPECT = (arg("expect", "") || "").split(",").map((w) => w.trim().toLowerCase()).filter(Boolean);

if (!SITE || !/^https?:\/\//.test(SITE)) bad("Pass --site <address of Talk>.");
if (!/^talk_[A-Za-z0-9_-]{20,}$/.test(KEY)) bad("Set TALK_LIVE_CHECK_KEY to the test learner's desktop key.");
if (!fs.existsSync(AUDIO)) bad(`No audio at ${AUDIO}.`);

const started = Date.now();
const steps = [];
const auth = { Authorization: `Bearer ${KEY}` };
let sessionId = null;

function bad(message) {
  console.error(`[live-check] ${message}`);
  process.exit(2);
}
async function step(name, fn) {
  const t = Date.now();
  try {
    const detail = await fn();
    steps.push({ name, ok: true, ms: Date.now() - t, ...(detail ? { detail } : {}) });
    console.log(`[live-check] ok    ${name}${detail ? `: ${detail}` : ""} (${Date.now() - t} ms)`);
    return true;
  } catch (err) {
    steps.push({ name, ok: false, ms: Date.now() - t, error: err.message });
    console.log(`[live-check] FAIL  ${name}: ${err.message}`);
    return false;
  }
}
async function get(url, init) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  return res;
}

const passed =
  (await step("site answers", async () => {
    const res = await get(`${SITE}/api/health`);
    if (!res.ok) throw new Error(`/api/health answered ${res.status}`);
    for (const p of ["/welcome", "/login", "/pricing", "/privacy"]) {
      const r = await get(`${SITE}${p}`, { redirect: "manual" });
      if (r.status >= 500) throw new Error(`${p} answered ${r.status}`);
    }
  })) &&
  (await step("the test learner's key works", async () => {
    const res = await get(`${SITE}/api/limits`, { headers: auth });
    if (res.status === 401) throw new Error("the key was refused");
    if (!res.ok) throw new Error(`/api/limits answered ${res.status}`);
  })) &&
  (await step("a recording is accepted", async () => {
    const body = new FormData();
    body.append("audio", new Blob([fs.readFileSync(AUDIO)], { type: "audio/wav" }), "live-check.wav");
    body.append("source", "meeting");
    body.append("start", "now"); // skip the hour a real call waits before checking
    body.append("topic", "Live check");
    const res = await fetch(`${SITE}/api/sessions`, { method: "POST", headers: auth, body, signal: AbortSignal.timeout(60_000) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.id) throw new Error(`upload answered ${res.status}${json.error ? `: ${json.error}` : ""}`);
    sessionId = json.id;
    return `recording ${json.id}`;
  })) &&
  (await step(`feedback within ${TIMEOUT_SEC} s`, async () => {
    const until = started + TIMEOUT_SEC * 1000;
    for (;;) {
      const res = await get(`${SITE}/api/sessions/${sessionId}`, { headers: auth });
      const json = await res.json().catch(() => ({}));
      if (json.status === "done") return `done after ${Math.round((Date.now() - started) / 1000)} s`;
      if (json.status === "failed") throw new Error(`analysis failed: ${json.error ?? "no reason given"}`);
      if (json.status === "needs_speaker") throw new Error("analysis is waiting for a voice choice");
      if (Date.now() > until) throw new Error(`still ${json.status ?? res.status} (${json.wait?.state ?? json.stage ?? "?"})`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  })) &&
  (!DB || !EXPECT.length ||
    (await step("the feedback is about what was said", async () => {
      const { default: postgres } = await import("postgres");
      const sql = postgres(DB, { max: 1, onnotice: () => {} });
      try {
        const [row] = await sql`select report from sessions where id = ${sessionId}`;
        const report = typeof row?.report === "string" ? JSON.parse(row.report) : row?.report;
        const transcript = String(report?.pronunciation?.transcript ?? "").toLowerCase();
        const words = transcript.split(/\s+/).filter(Boolean);
        // The clip is synthetic test speech, so what was heard can be shown: it tells a cut-off ending from a mishearing.
        const heard = `"${words.length > 12 ? "... " : ""}${words.slice(-12).join(" ")}"`;
        const missing = EXPECT.filter((w) => !transcript.includes(w));
        if (missing.length) throw new Error(`the transcript lacks: ${missing.join(", ")}; it ends ${heard}`);
        const lessons = report?.coach?.lessons?.length ?? 0;
        if (!lessons) throw new Error("no lessons in the feedback");
        return `${words.length} words heard, ${lessons} lessons, ending ${heard}`;
      } finally {
        await sql.end();
      }
    })));

// Tidy up whatever happened: the test learner keeps no recordings.
if (sessionId) {
  await step("the recording is deleted", async () => {
    const res = await get(`${SITE}/api/sessions/${sessionId}`, { method: "DELETE", headers: auth });
    if (!res.ok && res.status !== 404) throw new Error(`delete answered ${res.status}`);
  });
}

const ok = passed && steps.every((s) => s.ok);
console.log(JSON.stringify({ ok, site: SITE, seconds: Math.round((Date.now() - started) / 1000), steps }));
process.exit(ok ? 0 : 1);
