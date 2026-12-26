#!/usr/bin/env node
/**
 * The end-to-end test stack: Talk's production build, its worker, a fresh PostgreSQL database and the stand-in server,
 * all on this machine. Plain Node, no Docker, so it runs on Linux and macOS (GitHub's Ubuntu and Mac machines alike).
 *
 *   node scripts/e2e-stack.mjs up      fresh database, build (unless E2E_SKIP_BUILD=1), start, wait until healthy
 *   node scripts/e2e-stack.mjs down    stop it
 *   node scripts/e2e-stack.mjs restart-worker [waitMs]   kill the worker hard, wait, start it again
 *   node scripts/e2e-stack.mjs env     print the addresses tests use (also written to .e2e/stack.env)
 *
 * Settings (all optional):
 *   E2E_DATABASE_URL   default postgres://talk:talk@127.0.0.1:5432/talk_e2e. Dropped and made again on every `up`.
 *   E2E_PORT           the site, default 3200. E2E_STANDIN_PORT: the stand-in server, default 3901.
 *   E2E_HOST           the address browsers and apps use for this machine, default 127.0.0.1. An Android emulator
 *                      uses 10.0.2.2: set E2E_HOST=10.0.2.2 so sign-in links, Google's page and cookies match it.
 *   E2E_SKIP_BUILD=1   use the build that is already there (CI builds once).
 *   E2E_ADMIN=1        also build and start the admin dashboard (admin/, needs `npm ci` there once) on E2E_ADMIN_PORT
 *                      (default 3300), reading the test database through a read-only login, password e2e-admin-pass.
 *   E2E_DIR            logs, process ids, the test clock and audio, default .e2e/
 *
 * Every outside service is a stand-in (e2e/README.md): speech, AI, email, Google and the clock. No keys are passed on,
 * whatever the shell has: the stack starts with a clean environment.
 */
import { spawn, execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DIR = path.resolve(ROOT, process.env.E2E_DIR || ".e2e");
const PORT = Number(process.env.E2E_PORT || 3200);
const STANDIN_PORT = Number(process.env.E2E_STANDIN_PORT || 3901);
const HOST = process.env.E2E_HOST || "127.0.0.1";
const DB_URL = process.env.E2E_DATABASE_URL || "postgres://talk:talk@127.0.0.1:5432/talk_e2e";
const PIDS = path.join(DIR, "pids.json");
const ADMIN = process.env.E2E_ADMIN === "1";
const ADMIN_PORT = Number(process.env.E2E_ADMIN_PORT || 3300);
const ADMIN_PASSWORD = "e2e-admin-pass";

const site = `http://${HOST}:${PORT}`;
const standin = `http://127.0.0.1:${STANDIN_PORT}`;
const standinPublic = `http://${HOST}:${STANDIN_PORT}`;

function stackEnv() {
  const keep = ["PATH", "HOME", "TMPDIR", "LANG", "TZ", "NODE_OPTIONS", "SystemRoot", "FFMPEG_PATH"];
  const base = Object.fromEntries(keep.filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]));
  const secretFile = path.join(DIR, "secret");
  if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, crypto.randomBytes(32).toString("base64"));
  return {
    ...base,
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    DATABASE_URL: DB_URL,
    TALK_DATA_DIR: path.join(DIR, "data"),
    BETTER_AUTH_SECRET: fs.readFileSync(secretFile, "utf8"),
    BETTER_AUTH_URL: site,
    BETTER_AUTH_TRUSTED_ORIGINS: [site, `http://127.0.0.1:${PORT}`, `http://localhost:${PORT}`, `http://10.0.2.2:${PORT}`].join(","),
    // The address the site "had before": e2e/journeys/moved.spec.ts opens Talk there. Not localhost: Next calls itself by
    // that name to follow a form's redirect. Only for browsers on this machine: a phone can't reach it.
    ...(HOST === "127.0.0.1" ? { TALK_FORMER_HOSTS: `127.0.0.2:${PORT}` } : {}),
    TALK_PUBLIC_URL: site,
    // The stand-ins (src/lib/standins/) and the stand-in AI (src/lib/llm/fake.ts).
    TALK_STANDINS: "1",
    TALK_STANDIN_URL: standin,
    TALK_STANDIN_PUBLIC_URL: standinPublic,
    TALK_TEST_CLOCK_FILE: path.join(DIR, "clock-offset-ms"),
    TALK_STANDIN_FAULTS_FILE: path.join(DIR, "faults.json"),
    LLM_PROVIDER: "fake",
    TALK_FAKE_LLM: "1",
    SPEECH_LANGUAGE: "en-US",
    // One test run signs up many learners from one address.
    TALK_GUESTS_PER_NETWORK_DAILY: "10000",
    TALK_SIGNUPS_PER_NETWORK_DAILY: "10000",
    TALK_RETENTION: "0",
    TALK_STRIPE_AUTO_SETUP: "0",
    WORKER_STOP_WAIT_MS: "2000",
    // Call recordings are checked at once here (the real hour is covered by test/unit/jobs.test.ts).
    TALK_MEETING_HOLD_SEC: process.env.E2E_MEETING_HOLD_SEC ?? "0",
    // Like the server, three analyses at a time; quicker retries (2 s) and a stopped worker noticed in 10 s.
    ANALYSIS_CONCURRENCY: process.env.E2E_ANALYSIS_CONCURRENCY || "3",
    // Load tests (scripts/load-test.mjs) compare with the old behaviour by raising this.
    PASSWORD_HASH_CONCURRENCY: process.env.E2E_PASSWORD_HASH_CONCURRENCY || "2",
    JOB_RETRY_DELAY_SEC: "2",
    JOB_HEARTBEAT_SEC: "10",
    // The owner's alerts (spending, outages) go to a test address and a stand-in Slack.
    TALK_OWNER_EMAIL: "owner@talk.test",
    TALK_ALERT_SLACK_WEBHOOK: `${standin}/slack`,
  };
}

/** A login that can only read, like the dashboard's on the server (admin/README.md). Returns its address. */
async function readOnlyLogin() {
  const sql = postgres(DB_URL, { max: 1, onnotice: () => {} });
  const role = "talk_admin_e2e";
  try {
    const [exists] = await sql`select 1 from pg_roles where rolname = ${role}`;
    if (!exists) await sql.unsafe(`CREATE ROLE ${role} LOGIN PASSWORD '${role}'`);
    await sql.unsafe(`GRANT pg_read_all_data TO ${role}`);
  } finally {
    await sql.end();
  }
  const u = new URL(DB_URL);
  u.username = role;
  u.password = role;
  return u.toString();
}

function adminEnv(readOnlyUrl) {
  const base = Object.fromEntries(["PATH", "HOME", "TMPDIR", "LANG", "TZ", "SystemRoot"].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
  fs.mkdirSync(path.join(DIR, "state"), { recursive: true });
  return {
    ...base,
    NODE_ENV: "production",
    ADMIN_DATABASE_URL: readOnlyUrl,
    TALK_ADMIN_PASSWORD: ADMIN_PASSWORD,
    TALK_OWNER_EMAIL: "owner@talk.test",
    TALK_SERVER_STATE_DIR: path.join(DIR, "state"),
    TALK_SITE_URL: `http://127.0.0.1:${PORT}`,
    NEXT_TELEMETRY_DISABLED: "1",
  };
}

async function freshDatabase() {
  const u = new URL(DB_URL);
  const name = u.pathname.slice(1);
  if (!/^[a-z0-9_]+$/.test(name) || !/e2e|test/.test(name)) throw new Error(`Refusing to recreate database "${name}": its name must contain e2e or test.`);
  const admin = new URL(DB_URL);
  admin.pathname = "/postgres";
  const sql = postgres(admin.toString(), { max: 1, onnotice: () => {} });
  try {
    await sql.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await sql.unsafe(`CREATE DATABASE "${name}"`);
  } finally {
    await sql.end();
  }
}

function start(name, cmd, args, env) {
  const log = fs.openSync(path.join(DIR, `${name}.log`), "a");
  const child = spawn(cmd, args, { cwd: ROOT, env, stdio: ["ignore", log, log], detached: true });
  child.unref();
  return child.pid;
}

async function waitFor(what, check, ms = 90_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (await check().catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`${what} did not come up in ${ms / 1000} s. Logs: ${DIR}`);
}

function stop() {
  if (!fs.existsSync(PIDS)) return;
  for (const pid of Object.values(JSON.parse(fs.readFileSync(PIDS, "utf8")))) {
    try {
      process.kill(-pid, "SIGTERM");
    } catch {
      try {
        process.kill(pid, "SIGTERM");
      } catch {}
    }
  }
  fs.rmSync(PIDS);
}

function writeEnvFile() {
  const lines = { ...(ADMIN ? { E2E_ADMIN_URL: `http://127.0.0.1:${ADMIN_PORT}`, E2E_ADMIN_PASSWORD: ADMIN_PASSWORD } : {}), E2E_BASE_URL: site, E2E_STANDIN_URL: standin, E2E_STANDIN_PUBLIC_URL: standinPublic, E2E_DATABASE_URL: DB_URL, E2E_DIR: DIR };
  fs.writeFileSync(path.join(DIR, "stack.env"), Object.entries(lines).map(([k, v]) => `${k}=${v}`).join("\n") + "\n");
  return lines;
}

async function up() {
  stop();
  fs.mkdirSync(path.join(DIR, "data"), { recursive: true });
  for (const f of fs.readdirSync(DIR)) if (f.endsWith(".log")) fs.rmSync(path.join(DIR, f));
  fs.rmSync(path.join(DIR, "clock-offset-ms"), { force: true });
  fs.rmSync(path.join(DIR, "faults.json"), { force: true });
  const env = stackEnv();
  console.log(`[e2e] fresh database ${new URL(DB_URL).pathname.slice(1)}`);
  await freshDatabase();
  execFileSync(process.execPath, ["scripts/db-migrate.mjs"], { cwd: ROOT, env, stdio: "inherit" });
  if (process.env.E2E_SKIP_BUILD !== "1") {
    console.log("[e2e] building (npm run build)");
    execFileSync("npm", ["run", "--silent", "build"], { cwd: ROOT, env, stdio: "inherit" });
  }
  let adminUrl = null;
  if (ADMIN) {
    adminUrl = await readOnlyLogin();
    if (process.env.E2E_SKIP_BUILD !== "1") {
      console.log("[e2e] building the admin dashboard");
      execFileSync("npm", ["run", "--silent", "build"], { cwd: path.join(ROOT, "admin"), env: adminEnv(adminUrl), stdio: "inherit" });
    }
  }
  const pids = {
    standins: start("standins", process.execPath, ["e2e/standins/server.mjs"], { ...env, STANDIN_PORT: String(STANDIN_PORT) }),
    web: start("web", process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", String(PORT)], env),
    worker: start("worker", process.execPath, ["dist/worker.mjs"], env),
  };
  if (ADMIN) {
    const log = fs.openSync(path.join(DIR, "admin.log"), "a");
    const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(ADMIN_PORT)], { cwd: path.join(ROOT, "admin"), env: adminEnv(adminUrl), stdio: ["ignore", log, log], detached: true });
    child.unref();
    pids.admin = child.pid;
  }
  fs.writeFileSync(PIDS, JSON.stringify(pids));
  await waitFor("stand-in server", async () => (await fetch(`${standin}/_test/health`)).ok);
  await waitFor("site", async () => (await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok);
  await waitFor("worker", async () => fs.readFileSync(path.join(DIR, "worker.log"), "utf8").includes("Worker ready"));
  if (ADMIN) await waitFor("admin dashboard", async () => (await fetch(`http://127.0.0.1:${ADMIN_PORT}/login`)).ok);
  const lines = writeEnvFile();
  console.log(`[e2e] up: site ${site}, stand-ins ${standin}`);
  for (const [k, v] of Object.entries(lines)) console.log(`${k}=${v}`);
}

const cmd = process.argv[2];
if (cmd === "up") await up().catch((err) => {
  console.error(`[e2e] ${err.message}`);
  for (const f of ["web.log", "worker.log", "standins.log", "admin.log"]) {
    const p = path.join(DIR, f);
    if (fs.existsSync(p)) console.error(`--- ${f}\n` + fs.readFileSync(p, "utf8").split("\n").slice(-30).join("\n"));
  }
  stop();
  process.exit(1);
});
else if (cmd === "down") stop();
else if (cmd === "restart-worker") {
  // For the journey where the worker stops in the middle of a recording.
  const pids = JSON.parse(fs.readFileSync(PIDS, "utf8"));
  try {
    process.kill(-pids.worker, "SIGKILL");
  } catch {}
  await new Promise((r) => setTimeout(r, Number(process.argv[3] || 0)));
  pids.worker = start("worker", process.execPath, ["dist/worker.mjs"], stackEnv());
  fs.writeFileSync(PIDS, JSON.stringify(pids));
  console.log(`[e2e] worker restarted (pid ${pids.worker})`);
}
else if (cmd === "env") for (const [k, v] of Object.entries(writeEnvFile())) console.log(`${k}=${v}`);
else {
  console.error("Usage: node scripts/e2e-stack.mjs up | down | env");
  process.exit(2);
}
