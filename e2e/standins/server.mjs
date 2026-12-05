#!/usr/bin/env node
/**
 * The stand-in server for end-to-end tests: plays Resend (email) and Google (sign-in) for a local Talk test stack, and
 * gives tests a few controls. Talk only talks to it when TALK_STANDINS=1, which the app refuses on any address that
 * isn't this machine or a private network (src/lib/standins/guard.ts).
 *
 *   node e2e/standins/server.mjs            listens on STANDIN_PORT (default 3901)
 *
 * Talk's side (server to server):
 *   POST /resend/emails                     an email, in Resend's shape; kept in memory
 *   GET  /google/auth?...                   Google's sign-in page: an account chooser with Continue and Cancel
 *   POST /google/token                      swaps the code for tokens (an ID token naming the chosen account)
 *
 * Test controls (everything under /_test):
 *   GET    /_test/emails?to=<address>       emails, newest first, each with `link` (the button's address)
 *   GET    /_test/emails/latest?to=<address>&wait=<ms>   the newest one, waiting for it to arrive
 *   DELETE /_test/emails                    forget them all
 *   POST   /_test/google  {email, name?, emailVerified?}   the account the next Continue signs in as
 *   POST   /_test/fail    {service: "resend", times, status}   refuse the next few emails (outage journeys)
 *   POST   /_test/faults  {userId, llm?, speech?}   one learner's AI or speech fails: "quota", "error", "down",
 *                                           "slow", or null to clear (src/lib/standins/faults.ts)
 *   GET    /_test/clock                     {offsetMs}
 *   POST   /_test/clock   {offsetMs} or {advanceMs}   moves the clock of the site and the worker (TALK_TEST_CLOCK_FILE)
 *   GET    /_test/slack                     messages posted to the stand-in Slack webhook, newest first
 *   GET    /_test/health                    200 when up
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";

const PORT = Number(process.env.STANDIN_PORT || 3901);
const CLOCK_FILE = process.env.TALK_TEST_CLOCK_FILE || "";
const FAULTS_FILE = process.env.TALK_STANDIN_FAULTS_FILE || "";

const emails = [];
const slack = [];
const codes = new Map(); // code -> account
const failures = { resend: { times: 0, status: 503 } };
let nextAccount = null;
let defaultCount = 0;

function send(res, status, body, headers = {}) {
  const isText = typeof body === "string";
  res.writeHead(status, { "content-type": isText ? "text/html; charset=utf-8" : "application/json", "cache-control": "no-store", ...headers });
  res.end(isText ? body : JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString("utf8");
  if ((req.headers["content-type"] || "").includes("application/x-www-form-urlencoded")) return Object.fromEntries(new URLSearchParams(raw));
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/** The address of the email's button: the line "<label>: <url>" in the text, else the first address in it. */
function linkOf(text) {
  const urls = String(text || "").match(/https?:\/\/[^\s<>"]+/g) || [];
  return urls[0] || null;
}

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const b64url = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");

function idToken(account, clientId, nonce) {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: "https://accounts.google.com",
    aud: clientId,
    sub: account.sub,
    email: account.email,
    email_verified: account.emailVerified !== false,
    name: account.name,
    given_name: account.name.split(" ")[0],
    picture: undefined,
    iat: now,
    exp: now + 3600,
    ...(nonce ? { nonce } : {}),
  };
  // Talk reads the claims; only real Google's tokens are checked for a signature, so this one carries none that counts.
  return `${b64url({ alg: "RS256", kid: "stand-in", typ: "JWT" })}.${b64url(claims)}.${b64url("stand-in")}`;
}

function accountFor(email, name) {
  const e = String(email).trim().toLowerCase();
  return { email: e, name: name || e.split("@")[0], sub: "standin-" + crypto.createHash("sha256").update(e).digest("hex").slice(0, 20) };
}

function googlePage(q) {
  const suggested = nextAccount?.email || q.get("login_hint") || `google-${Date.now().toString(36)}-${++defaultCount}@talk.test`;
  const hidden = ["redirect_uri", "state", "client_id", "nonce"].map((k) => `<input type="hidden" name="${k}" value="${escape(q.get(k) || "")}">`).join("");
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in - Google Accounts (stand-in)</title>
<style>body{font-family:system-ui,sans-serif;max-width:420px;margin:48px auto;padding:0 20px;color:#202124}h1{font-size:22px;font-weight:500}
input[type=email],input[type=text]{width:100%;padding:12px;margin:6px 0 14px;border:1px solid #ccc;border-radius:4px;font-size:16px;box-sizing:border-box}
button{padding:10px 22px;border-radius:4px;border:0;font-size:15px;margin-right:8px}.go{background:#1a73e8;color:#fff}.no{background:#eee}</style></head>
<body><p>Stand-in Google, for tests</p><h1>Choose an account</h1><p>to continue to Talk</p>
<form method="post" action="/google/choose">${hidden}
<label>Email<input type="email" name="email" value="${escape(suggested)}" required></label>
<label>Name<input type="text" name="name" value="${escape(nextAccount?.name || "Test Learner")}"></label>
<button class="go" name="action" value="continue" type="submit">Continue</button>
<button class="no" name="action" value="cancel" type="submit" formnovalidate>Cancel</button></form></body></html>`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const p = url.pathname;
  try {
    // --- Resend
    if (req.method === "POST" && p === "/resend/emails") {
      const body = await readBody(req);
      if (failures.resend.times > 0) {
        failures.resend.times--;
        return send(res, failures.resend.status, { message: "stand-in outage" });
      }
      const email = { id: crypto.randomUUID(), at: new Date().toISOString(), from: body.from, to: [].concat(body.to || []).map((t) => String(t).toLowerCase()), subject: body.subject, text: body.text, html: body.html, headers: body.headers || {} };
      email.link = linkOf(email.text);
      emails.unshift(email);
      if (emails.length > 500) emails.pop();
      return send(res, 200, { id: email.id });
    }
    // --- Slack (the owner's alerts, TALK_ALERT_SLACK_WEBHOOK)
    if (req.method === "POST" && p === "/slack") {
      slack.unshift({ at: new Date().toISOString(), ...(await readBody(req)) });
      return send(res, 200, "ok");
    }
    if (p === "/_test/slack") return send(res, 200, slack);
    // --- Google
    if (req.method === "GET" && p === "/google/auth") return send(res, 200, googlePage(url.searchParams));
    if (req.method === "POST" && p === "/google/choose") {
      const f = await readBody(req);
      const back = new URL(f.redirect_uri);
      back.searchParams.set("state", f.state || "");
      if (f.action === "cancel") back.searchParams.set("error", "access_denied");
      else {
        const account = { ...accountFor(f.email, f.name), emailVerified: nextAccount?.emailVerified };
        const code = "standin-" + crypto.randomBytes(12).toString("hex");
        codes.set(code, { account, clientId: f.client_id, nonce: f.nonce });
        back.searchParams.set("code", code);
        nextAccount = null;
      }
      return send(res, 302, "", { location: back.toString() });
    }
    if (req.method === "POST" && p === "/google/token") {
      const f = await readBody(req);
      const c = codes.get(f.code);
      if (!c) return send(res, 400, { error: "invalid_grant" });
      codes.delete(f.code);
      return send(res, 200, { access_token: "standin-" + crypto.randomBytes(8).toString("hex"), id_token: idToken(c.account, c.clientId || f.client_id, c.nonce), expires_in: 3600, scope: "openid email profile", token_type: "Bearer" });
    }
    // --- Test controls
    if (p === "/_test/health") return send(res, 200, { ok: true });
    if (p === "/_test/emails" && req.method === "DELETE") {
      emails.length = 0;
      return send(res, 200, { ok: true });
    }
    if (p === "/_test/emails" || p === "/_test/emails/latest") {
      const to = url.searchParams.get("to")?.toLowerCase();
      const pick = () => emails.filter((e) => !to || e.to.includes(to));
      if (p === "/_test/emails") return send(res, 200, pick());
      const until = Date.now() + Math.min(Number(url.searchParams.get("wait") || 0), 60_000);
      while (!pick().length && Date.now() < until) await new Promise((r) => setTimeout(r, 200));
      const e = pick()[0];
      return e ? send(res, 200, e) : send(res, 404, { error: "no email yet" });
    }
    if (p === "/_test/google" && req.method === "POST") {
      const b = await readBody(req);
      nextAccount = { email: b.email, name: b.name, emailVerified: b.emailVerified };
      return send(res, 200, { ok: true });
    }
    if (p === "/_test/fail" && req.method === "POST") {
      const b = await readBody(req);
      if (!failures[b.service]) return send(res, 400, { error: "unknown service" });
      failures[b.service] = { times: Number(b.times ?? 1), status: Number(b.status ?? 503) };
      return send(res, 200, failures[b.service]);
    }
    if (p === "/_test/faults" && req.method === "POST") {
      if (!FAULTS_FILE) return send(res, 400, { error: "TALK_STANDIN_FAULTS_FILE is not set" });
      const b = await readBody(req);
      if (!b.userId) return send(res, 400, { error: "userId is required" });
      const all = fs.existsSync(FAULTS_FILE) ? JSON.parse(fs.readFileSync(FAULTS_FILE, "utf8") || "{}") : {};
      const mine = { ...(all[b.userId] || {}) };
      for (const k of ["llm", "speech"]) if (k in b) b[k] ? (mine[k] = b[k]) : delete mine[k];
      if (Object.keys(mine).length) all[b.userId] = mine;
      else delete all[b.userId];
      fs.writeFileSync(FAULTS_FILE, JSON.stringify(all));
      await new Promise((r) => setTimeout(r, 400));
      return send(res, 200, all[b.userId] || {});
    }
    if (p === "/_test/clock") {
      const read = () => (CLOCK_FILE && fs.existsSync(CLOCK_FILE) ? Number(fs.readFileSync(CLOCK_FILE, "utf8")) || 0 : 0);
      if (req.method === "POST") {
        if (!CLOCK_FILE) return send(res, 400, { error: "TALK_TEST_CLOCK_FILE is not set" });
        const b = await readBody(req);
        const offsetMs = b.offsetMs !== undefined ? Number(b.offsetMs) : read() + Number(b.advanceMs || 0);
        fs.writeFileSync(CLOCK_FILE, String(offsetMs));
        // The site and the worker read the file at most every 200 ms.
        await new Promise((r) => setTimeout(r, 400));
        return send(res, 200, { offsetMs, now: new Date(Date.now() + offsetMs).toISOString() });
      }
      return send(res, 200, { offsetMs: read() });
    }
    send(res, 404, { error: `stand-in server has no ${req.method} ${p}` });
  } catch (err) {
    send(res, 500, { error: String(err?.message || err) });
  }
});

server.listen(PORT, "0.0.0.0", () => console.log(`[stand-ins] listening on :${PORT}`));
