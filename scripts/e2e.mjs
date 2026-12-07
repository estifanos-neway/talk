#!/usr/bin/env node
/**
 * End-to-end check of the analysis pipeline against the generated fixtures (run `npm run fixtures` first).
 * Uploads each case to a running server, waits for the analysis, then checks the report.
 *
 *   E2E_URL=http://127.0.0.1:3100 npm run test:e2e [case ...]
 *
 * Use a server started with ANALYSIS_CACHE=1, TALK_DATA_DIR=~/.talk-test and a test database so re-runs are free and don't
 * touch real data. Reports are read from that database: E2E_DATABASE_URL, else DATABASE_URL (the server's).
 * Full reports are written to test/results/<case>.json for inspection.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadEnv } from "./env.mjs";

loadEnv();
const BASE = process.env.E2E_URL || "http://127.0.0.1:3100";
const FIX = "test/fixtures";
const OUT = "test/results";
const TEST_DATA = path.resolve(process.env.TALK_TEST_DATA_DIR || path.join(os.homedir(), ".talk-test"));
const DB_URL = process.env.E2E_DATABASE_URL || process.env.DATABASE_URL;
const headers = process.env.TALK_API_TOKEN ? { Authorization: `Bearer ${process.env.TALK_API_TOKEN}` } : {};

const lower = (s) => (s ?? "").toLowerCase();
const has = (text, needle) => lower(text).includes(lower(needle));

const CASES = {
  "standup-two-track": {
    form: { audio: "standup/mic.wav", others: "standup/others.wav", source: "meeting", start: "now", topic: "Team stand-up" },
    checks: (r) => [
      ["has a conversation with other speakers", r.conversation?.some((t) => t.speaker === "others")],
      ["caught 'users was'", r.coach.grammarIssues.some((g) => has(g.original, "users was"))],
      ["caught 'results is'", r.coach.grammarIssues.some((g) => has(g.original, "results is"))],
      ["flagged the dodged question about blockers", r.coach.conversationFeedback.moments.some((m) => has(m.context, "block") && m.verdict !== "answered well")],
      ["flagged the vague timeline", r.coach.conversationFeedback.moments.some((m) => (has(m.context, "video") || has(m.context, "ready")) && m.verdict !== "answered well")],
      ["answers score reflects the dodge (< 75)", r.skills.relevance < 75],
      ["counted 'hmm' as a filler", r.fluency.fillers.some((f) => f.word === "hmm")],
      ["mic transcript has no colleague lines", !has(r.pronunciation.transcript, "is anything blocking you")],
      ["lessons have drill sentences", r.coach.lessons.every((l) => l.drillSentences.length >= 2)],
      ["no long pauses counted while listening", r.fluency.longPauseCount <= 2],
    ],
  },
  "standup-leaky-mic": {
    form: { audio: "standup/mic-leak.wav", others: "standup/others.wav", source: "meeting", start: "now", topic: "Team stand-up" },
    checks: (r) => [
      ["mic transcript has no colleague lines", !has(r.pronunciation.transcript, "is anything blocking you") && !has(r.pronunciation.transcript, "let's move on")],
      ["still caught 'users was'", r.coach.grammarIssues.some((g) => has(g.original, "users was"))],
    ],
  },
  "explain-jargon": {
    form: { audio: "explain/mic.wav", others: "explain/others.wav", source: "meeting", start: "now", topic: "Database migration review" },
    checks: (r) => [
      ["flagged jargon for a non-technical listener", has(JSON.stringify(r.coach.conversationFeedback) + JSON.stringify(r.coach.lessons), "jargon") || has(JSON.stringify(r.coach.conversationFeedback), "technical")],
      ["caught 'more faster' or 'much more better'", r.coach.grammarIssues.some((g) => has(g.original, "more faster") || has(g.original, "more better"))],
    ],
  },
  "practice-mic-only": {
    form: { audio: "standup/mic.wav", source: "practice", topic: "Give an update on your project" },
    checks: (r) => [
      ["no conversation for mic-only", r.conversation === null],
      ["caught 'users was'", r.coach.grammarIssues.some((g) => has(g.original, "users was"))],
    ],
  },
};

async function upload(form) {
  const body = new FormData();
  for (const [k, v] of Object.entries(form)) {
    if (k === "audio" || k === "others") body.append(k, new Blob([fs.readFileSync(path.join(FIX, v))], { type: "audio/wav" }), path.basename(v));
    else body.append(k, v);
  }
  const res = await fetch(`${BASE}/api/sessions`, { method: "POST", body, headers });
  const json = await res.json();
  if (!res.ok) throw new Error(`Upload failed: ${res.status} ${json.error}`);
  return json.id;
}

async function waitFor(id) {
  for (let i = 0; i < 120; i++) {
    const res = await fetch(`${BASE}/api/sessions/${id}`, { headers });
    const json = await res.json();
    if (json.status !== "processing") return json;
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("Timed out waiting for analysis");
}

/** Reads one column of a recording straight from the test database. */
async function readSession(id, column) {
  if (!DB_URL) throw new Error("Set E2E_DATABASE_URL (or DATABASE_URL) to the test server's database.");
  const { default: postgres } = await import("postgres");
  const sql = postgres(DB_URL, { max: 1, onnotice: () => {} });
  try {
    const [row] = await sql`SELECT report, pending FROM sessions WHERE id = ${id}`;
    return row?.[column] ?? null;
  } finally {
    await sql.end();
  }
}

const readReport = (id) => readSession(id, "report");

async function drillCheck() {
  const file = path.join(FIX, "drill/sentence.wav");
  if (!fs.existsSync(file)) return [["drill fixture missing (run npm run fixtures)", false]];
  const body = new FormData();
  body.append("audio", new Blob([fs.readFileSync(file)], { type: "audio/wav" }), "sentence.wav");
  body.append("text", fs.readFileSync(path.join(FIX, "drill/sentence.txt"), "utf8"));
  const res = await fetch(`${BASE}/api/drills`, { method: "POST", body, headers });
  const json = await res.json();
  fs.writeFileSync(path.join(OUT, "drill.json"), JSON.stringify(json, null, 2));
  return [
    ["drill scored", res.ok && json.scores?.pronunciation > 50],
    ["drill per-word results", (json.words?.length ?? 0) >= 5],
  ];
}

fs.mkdirSync(OUT, { recursive: true });
const only = process.argv.slice(2);
let failures = 0;
for (const [name, c] of Object.entries(CASES)) {
  if (only.length && !only.includes(name)) continue;
  const t0 = Date.now();
  try {
    const id = await upload(c.form);
    const status = await waitFor(id);
    if (status.status !== "done") throw new Error(`Analysis failed: ${status.error}`);
    const report = await readReport(id);
    fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(report, null, 2));
    console.log(`\n${name} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    for (const [label, ok] of c.checks(report)) {
      console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
      if (!ok) failures++;
    }
  } catch (err) {
    console.log(`\n${name}\n  FAIL  ${err.message}`);
    failures++;
  }
}
/** Uploads a single-track video with three voices, picks the user's voice, and checks the result. */
async function uploadCheck() {
  await fetch(`${BASE}/api/voice`, { method: "DELETE", headers }); // start without a known voice, so we're asked
  const body = new FormData();
  body.append("file", new Blob([fs.readFileSync(path.join(FIX, "standup/mixed.mp4"))], { type: "video/mp4" }), "standup.mp4");
  body.append("topic", "Uploaded stand-up video");
  const res = await fetch(`${BASE}/api/uploads`, { method: "POST", body, headers });
  const { id, error } = await res.json();
  if (!res.ok) return [[`upload accepted (${error})`, false]];
  let status = await waitFor(id);
  const checks = [["asked which voice is the user's", status.status === "needs_speaker"]];
  if (status.status !== "needs_speaker") return checks;

  const { speakers } = await readSession(id, "pending");
  checks.push(["found 3 speakers", speakers.length === 3]);
  const me = speakers.find((s) => s.samples.some((t) => /onboarding|was looking|results is/i.test(t)));
  checks.push(["the user's samples identify them", Boolean(me)]);
  if (!me) return checks;

  const pick = await fetch(`${BASE}/api/sessions/${id}/speaker`, { method: "POST", body: JSON.stringify({ speaker: me.speaker }), headers: { ...headers, "Content-Type": "application/json" } });
  checks.push(["speaker choice accepted", pick.ok]);
  status = await waitFor(id);
  checks.push([`analysis finished (${status.error ?? status.status})`, status.status === "done"]);
  if (status.status !== "done") return checks;
  const r = await readReport(id);
  fs.writeFileSync(path.join(OUT, "upload-video.json"), JSON.stringify(r, null, 2));
  checks.push(
    ["conversation has the others", r.conversation?.some((t) => t.speaker === "others")],
    ["user's track has no colleague lines", !has(r.pronunciation.transcript, "anything blocking you")],
    ["caught 'users was'", r.coach.grammarIssues.some((g) => has(g.original, "users was"))],
    ["audio deleted after analysis", !fs.existsSync(path.join(TEST_DATA, "pending-audio", `${id}.pcm`))],
  );
  return checks;
}

if (!only.length || only.includes("upload")) {
  console.log("\nupload (video, 3 voices)");
  for (const [label, ok] of await uploadCheck()) {
    console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
    if (!ok) failures++;
  }
}

/** With a learned voice (from a practice session), an upload is matched to the user without asking. */
async function autoMatchCheck() {
  await fetch(`${BASE}/api/voice`, { method: "DELETE", headers });
  const practiceId = await upload({ audio: "explain/mic.wav", source: "practice", topic: "Explain a technical decision" });
  await waitFor(practiceId);
  const voice = await (await fetch(`${BASE}/api/voice`, { headers })).json();
  const checks = [["learned the voice from a practice session", voice.learned]];
  const body = new FormData();
  body.append("file", new Blob([fs.readFileSync(path.join(FIX, "standup/mixed.mp4"))], { type: "video/mp4" }), "standup.mp4");
  body.append("topic", "Uploaded stand-up, voice known");
  const res = await fetch(`${BASE}/api/uploads`, { method: "POST", body, headers });
  const { id } = await res.json();
  const status = await waitFor(id);
  checks.push([`picked the user automatically (status: ${status.status})`, status.status === "done"]);
  if (status.status === "done") {
    const r = await readReport(id);
    checks.push(["analysed the right voice", r.coach.grammarIssues.some((g) => has(g.original, "users was")) && !has(r.pronunciation.transcript, "anything blocking you")]);
  }
  return checks;
}

if (!only.length || only.includes("voice")) {
  console.log("\nvoice recognition");
  for (const [label, ok] of await autoMatchCheck()) {
    console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
    if (!ok) failures++;
  }
}

if (!only.length || only.includes("drill")) {
  console.log("\ndrill");
  for (const [label, ok] of await drillCheck()) {
    console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
    if (!ok) failures++;
  }
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
