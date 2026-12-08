#!/usr/bin/env node
/**
 * Load test for a running Talk (TAL-48, TAL-49). Never against production: it refuses any site but this machine.
 *
 *   node scripts/load-test.mjs recordings --site http://127.0.0.1:3000 --db postgres://... [--count 10]
 *       [--audio e2e/fixtures/live-check.wav] [--slow <faults file>]
 *     Makes `count` test learners (is_test, @talk.test, with a desktop key each), sends one recording from each at the
 *     same moment, and reports when each one's feedback was ready. --slow (stand-ins only) makes the stand-in speech
 *     and AI take 20 s each, so a job takes about as long as a real one (~45 s) for free. The learners are deleted
 *     at the end (everything they own cascades).
 *
 *   node scripts/load-test.mjs signups --site http://127.0.0.1:3000 --db postgres://... [--count 120]
 *     Sends `count` sign-ups at the same moment while opening a page every 250 ms, and reports the slowest sign-up and
 *     the worst page wait meanwhile. The accounts (load-*@talk.test) are deleted at the end. The site needs email off
 *     or stand-ins (no real emails), no captcha, and BETTER_AUTH_TRUSTED_ORIGINS=<--site>; each sign-up comes from
 *     its own X-Forwarded-For address so the per-network limits stay out of the way.
 *
 * On the server, run it inside the web container of staging, so the database address never leaves it:
 *   sudo docker compose -p talk-staging -f infra/compose.yml -f infra/compose.staging.yml exec -T web \
 *     sh -c 'node scripts/load-test.mjs signups --site http://127.0.0.1:3000 --db "$DATABASE_URL"'
 * Prints a last JSON line with the numbers. Costs: with real services, each recording is one paid analysis.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const mode = process.argv[2];
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const SITE = (arg("site", "") || "").replace(/\/+$/, "");
const DB = arg("db", process.env.DATABASE_URL);
const RUN = `load-${Date.now().toString(36)}`;
// Sign-ups come from 10.<NET>.<n>.x: a /24 network of their own (at most two per network up to 512), new each run.
const NET = crypto.randomInt(256);

function bad(message) {
  console.error(`[load] ${message}`);
  process.exit(2);
}
if (!["recordings", "signups"].includes(mode)) bad("Say recordings or signups.");
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(SITE)) bad("Pass --site http://127.0.0.1:<port> (this machine only).");
if (!DB) bad("Pass --db or set DATABASE_URL.");

const sql = postgres(DB, { max: 2, onnotice: () => {} });
const sec = (ms) => Math.round(ms / 100) / 10;
const pct = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cleanUp() {
  const gone = await sql`delete from "user" where is_test and email like ${`${RUN}-%@talk.test`} returning id`;
  console.log(`[load] removed ${gone.length} test learners`);
}

async function recordings() {
  const count = Number(arg("count", "10"));
  const audio = fs.readFileSync(path.resolve(root, arg("audio", "e2e/fixtures/live-check.wav")));
  const learners = [];
  for (let i = 0; i < count; i++) {
    const id = `${RUN}-${i}`;
    await sql`insert into "user" (id, name, email, email_verified, is_test, created_at, updated_at)
              values (${id}, 'Load test', ${`${id}@talk.test`}, true, true, now(), now())`;
    const token = `talk_${crypto.randomBytes(24).toString("base64url")}`;
    await sql`insert into desktop_keys (id, user_id, label, token_hash, created_at)
              values (${crypto.randomUUID()}, ${id}, 'Load test', ${crypto.createHash("sha256").update(token).digest("hex")}, now())`;
    learners.push({ id, token });
  }
  const slow = arg("slow");
  if (slow) {
    const faults = fs.existsSync(slow) ? JSON.parse(fs.readFileSync(slow, "utf8") || "{}") : {};
    for (const l of learners) faults[l.id] = { speech: "slow", llm: "slow" };
    fs.writeFileSync(slow, JSON.stringify(faults));
  }

  const start = Date.now();
  const results = await Promise.all(
    learners.map(async (l) => {
      const auth = { Authorization: `Bearer ${l.token}` };
      const body = new FormData();
      body.append("audio", new Blob([audio], { type: "audio/wav" }), "load.wav");
      body.append("source", "meeting");
      body.append("start", "now");
      body.append("topic", "Load test");
      const res = await fetch(`${SITE}/api/sessions`, { method: "POST", headers: auth, body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.id) return { ok: false, error: `upload ${res.status} ${json.error ?? ""}` };
      const accepted = Date.now() - start;
      let firstEstimate = null;
      for (;;) {
        await sleep(2000);
        const s = await (await fetch(`${SITE}/api/sessions/${json.id}`, { headers: auth })).json().catch(() => ({}));
        if (firstEstimate === null && s.wait?.doneInSec != null) firstEstimate = s.wait.doneInSec;
        if (s.status === "done") return { ok: true, accepted, readyMs: Date.now() - start, firstEstimate };
        if (s.status === "failed") return { ok: false, error: s.error ?? "failed" };
        if (Date.now() - start > 30 * 60_000) return { ok: false, error: `still ${s.status} after 30 min` };
      }
    }),
  );
  if (slow) {
    const faults = JSON.parse(fs.readFileSync(slow, "utf8") || "{}");
    for (const l of learners) delete faults[l.id];
    fs.writeFileSync(slow, JSON.stringify(faults));
  }
  const ready = results.filter((r) => r.ok).map((r) => r.readyMs);
  const out = {
    mode,
    count,
    ok: ready.length,
    failed: results.filter((r) => !r.ok).map((r) => r.error),
    firstReadySec: ready.length ? sec(Math.min(...ready)) : null,
    medianReadySec: ready.length ? sec(pct(ready, 50)) : null,
    lastReadySec: ready.length ? sec(Math.max(...ready)) : null,
    readySec: ready.sort((a, b) => a - b).map(sec),
  };
  const runs = await sql`select extract(epoch from finished_at - started_at)::float as run from analysis_jobs
                         where user_id like ${`${RUN}-%`} and status = 'done'`;
  out.medianJobSec = runs.length ? sec(pct(runs.map((r) => r.run * 1000), 50)) : null;
  return out;
}

async function signups() {
  const count = Number(arg("count", "120"));
  let stop = false;
  const pageWaits = [];
  const probe = (async () => {
    while (!stop) {
      const t = Date.now();
      await fetch(`${SITE}/login`).then((r) => r.arrayBuffer()).catch(() => {});
      pageWaits.push(Date.now() - t);
      await sleep(250);
    }
  })();
  await sleep(1000); // a baseline first
  const start = Date.now();
  const results = await Promise.all(
    Array.from({ length: count }, async (_, i) => {
      const t = Date.now();
      const email = `${RUN}-${i}@talk.test`;
      const res = await fetch(`${SITE}/api/auth/sign-up/email`, {
        method: "POST",
        // Each from its own network address, so the per-network limits don't stop the burst (what's measured is the
        // site's own capacity). The site must trust this origin (BETTER_AUTH_TRUSTED_ORIGINS) and have no captcha.
        headers: { "Content-Type": "application/json", Origin: SITE, "X-Forwarded-For": `10.${NET}.${i & 255}.${1 + ((i >> 8) & 127)}` },
        body: JSON.stringify({ email, password: "load-test-pass-1", name: "Load test", callbackURL: "/" }),
      }).catch((err) => ({ ok: false, status: String(err.message) }));
      return { ok: res.ok, status: res.status, ms: Date.now() - t };
    }),
  );
  const burstMs = Date.now() - start;
  await sleep(1000);
  stop = true;
  await probe;
  // Better Auth marks no test flag on sign-up; these are ours by address.
  await sql`update "user" set is_test = true where email like ${`${RUN}-%@talk.test`}`;
  const times = results.map((r) => r.ms);
  return {
    mode,
    count,
    ok: results.filter((r) => r.ok).length,
    statuses: [...new Set(results.filter((r) => !r.ok).map((r) => r.status))],
    allDoneSec: sec(burstMs),
    medianSignupSec: sec(pct(times, 50)),
    slowestSignupSec: sec(Math.max(...times)),
    worstPageWaitSec: sec(Math.max(...pageWaits)),
    p95PageWaitSec: sec(pct(pageWaits, 95)),
  };
}

try {
  const out = mode === "recordings" ? await recordings() : await signups();
  console.log(JSON.stringify(out));
} finally {
  await cleanUp().catch((err) => console.error("[load] clean-up failed:", err.message));
  await sql.end();
}
