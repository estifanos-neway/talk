// Load test against staging web (127.0.0.1:3400). Each simulated person gets its own X-Forwarded-For, as real people
// on different networks would. node load.mjs <signups> <recordings> <tag>
import crypto from "node:crypto";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const [N = "30", R = "10", TAG = "a"] = process.argv.slice(2);
const WEB = "http://127.0.0.1:3400", ORIGIN = "https://staging.talk.estifanos.dev";
const WAV = fs.readFileSync(process.env.WAV || "/tmp/claude-1000/tal19/speech.wav");
const sql = (q) => execFileSync("/tmp/claude-1000/tal19/psql.sh", ["staging", q]).toString().trim();
const now = () => performance.now();
const log = (...a) => console.log(`[${new Date().toISOString().slice(11, 19)}]`, ...a);
const ip = (i) => `10.${TAG.charCodeAt(0) % 200}.${i % 250}.${Math.floor(i / 250) + 1}`;
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]) : null; };
const H = (i, extra = {}) => ({ origin: ORIGIN, "x-forwarded-for": ip(i), "x-captcha-response": "XXXX.DUMMY.TOKEN.XXXX", ...extra });

// A probe that keeps asking for pages while the load runs: the site must keep answering.
const probe = { n: 0, bad: 0, ms: [] };
let probing = true;
(async () => { while (probing) { const t = now(); try { const r = await fetch(`${WEB}/login`, { headers: { "x-forwarded-for": "10.99.0.1" } }); if (!r.ok) probe.bad++; } catch { probe.bad++; } probe.ms.push(now() - t); probe.n++; await new Promise((r) => setTimeout(r, 500)); } })();

// 1. N sign-ups at once.
const people = Array.from({ length: Number(N) }, (_, i) => ({ i, email: `load-${TAG}-${i}@talk.test`, password: crypto.randomBytes(9).toString("hex") }));
let t0 = now();
const ups = await Promise.all(people.map(async (p) => { const t = now(); const r = await fetch(`${WEB}/api/auth/sign-up/email`, { method: "POST", headers: H(p.i, { "content-type": "application/json" }), body: JSON.stringify({ email: p.email, password: p.password, name: `load ${p.i}` }) }).catch((e) => ({ ok: false, status: e.message })); return { ok: r.ok, status: r.status, ms: now() - t }; }));
const upWall = now() - t0;
log(`sign-ups: ${ups.filter((u) => u.ok).length}/${N} ok in ${(upWall / 1000).toFixed(1)} s; p50 ${pct(ups.map((u) => u.ms), 0.5)} ms, p95 ${pct(ups.map((u) => u.ms), 0.95)} ms; statuses ${JSON.stringify(ups.reduce((m, u) => ((m[u.status] = (m[u.status] || 0) + 1), m), {}))}`);

// 2. Each opens the email link (signed by the server's secret, as the email carries) and agrees to recording.
const ids = Object.fromEntries(sql(`select email, id from "user" where email like 'load-${TAG}-%@talk.test'`).split("\n").filter(Boolean).map((l) => l.split("\t")));
const links = execFileSync("sudo", ["docker", "exec", "-i", "-w", "/app", "talk-staging-web-1", "node", "--input-type=module", "-e", `
const { signJWT } = await import("/app/node_modules/better-auth/dist/crypto/jwt.mjs");
const people = JSON.parse(require("fs").readFileSync(0, "utf8"));`.replace('require("fs")', '(await import("node:fs")).default') + `
for (const [email, id] of people) { const t = await signJWT({ email, userId: id }, process.env.BETTER_AUTH_SECRET, 3600); console.log(email + " " + t); }`], { input: JSON.stringify(Object.entries(ids)) }).toString().trim().split("\n").map((l) => l.split(" "));
const tokens = Object.fromEntries(links);
await Promise.all(people.map(async (p) => {
  if (!tokens[p.email]) return;
  const r = await fetch(`${WEB}/api/auth/verify-email?token=${tokens[p.email]}&callbackURL=%2F`, { headers: H(p.i), redirect: "manual" });
  p.cookie = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  if (p.cookie) await fetch(`${WEB}/api/consent`, { method: "POST", headers: H(p.i, { cookie: p.cookie }) });
}));
log(`signed in: ${people.filter((p) => p.cookie).length}/${N}`);

// 3. R recordings at once (the same short clip, so speech scoring is cached after the first).
const who = people.filter((p) => p.cookie).slice(0, Number(R));
t0 = now();
const recs = await Promise.all(who.map(async (p) => {
  const body = new FormData();
  body.append("audio", new Blob([WAV], { type: "audio/wav" }), "talk.wav");
  body.append("source", "practice"); body.append("topic", "Load test talk");
  const t = now();
  const r = await fetch(`${WEB}/api/sessions`, { method: "POST", body, headers: H(p.i, { cookie: p.cookie }) });
  const j = await r.json().catch(() => ({}));
  return { p, ok: r.ok, status: r.status, id: j.id, err: j.error, postMs: now() - t, start: t };
}));
log(`uploads: ${recs.filter((r) => r.ok).length}/${who.length} accepted; p95 ${pct(recs.map((r) => r.postMs), 0.95)} ms; ${JSON.stringify(recs.filter((r) => !r.ok).map((r) => `${r.status} ${r.err}`).slice(0, 3))}`);
const done = await Promise.all(recs.filter((r) => r.ok).map(async (r) => {
  for (let k = 0; k < 600; k++) {
    const res = await fetch(`${WEB}/api/sessions/${r.id}`, { headers: H(r.p.i, { cookie: r.p.cookie }) }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    if (j.status && j.status !== "processing" && j.status !== "queued") return { status: j.status, sec: (now() - r.start) / 1000 };
    await new Promise((x) => setTimeout(x, 2000));
  }
  return { status: "timeout", sec: (now() - r.start) / 1000 };
}));
probing = false;
const secs = done.map((d) => d.sec);
log(`recordings finished: ${done.filter((d) => d.status === "done").length}/${done.length} done (${JSON.stringify(done.reduce((m, d) => ((m[d.status] = (m[d.status] || 0) + 1), m), {}))}); first ${Math.min(...secs).toFixed(0)} s, p50 ${pct(secs, 0.5)} s, last ${Math.max(...secs).toFixed(0)} s`);
log(`site probe during the run: ${probe.n} requests, ${probe.bad} failed, p50 ${pct(probe.ms, 0.5)} ms, p95 ${pct(probe.ms, 0.95)} ms, max ${Math.round(Math.max(...probe.ms))} ms`);
console.log("RESULT " + JSON.stringify({ N: Number(N), R: Number(R), signupsOk: ups.filter((u) => u.ok).length, signupWallS: +(upWall / 1000).toFixed(1), signupP95: pct(ups.map((u) => u.ms), 0.95), uploadsOk: recs.filter((r) => r.ok).length, done: done.filter((d) => d.status === "done").length, lastS: Math.round(Math.max(...secs)), p50S: pct(secs, 0.5), probeBad: probe.bad, probeP95: pct(probe.ms, 0.95), probeMax: Math.round(Math.max(...probe.ms)) }));
