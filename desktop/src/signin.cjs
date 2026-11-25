/**
 * Signing the desktop app in with Talk, instead of copying a key.
 *
 * Browser: the app listens on a random port on this computer only (127.0.0.1), opens
 * <server>/desktop/connect?port=…&state=… in the browser, where the user (already signed in, usually) taps Connect.
 * The page sends the browser back to http://127.0.0.1:<port>/callback with a one-time code; the app checks the
 * state, swaps the code for its own key (POST /api/desktop/exchange) and shows a "you can close this tab" page.
 *
 * Password: the fallback, signing in inside the app (POST /api/desktop/signin).
 */
const crypto = require("node:crypto");
const http = require("node:http");
const os = require("node:os");

const label = () => `Desktop app (${os.hostname().replace(/\.local$/, "").slice(0, 40)})`;
const TIMEOUT_MS = 5 * 60 * 1000;

const done = (title, body) => `<!doctype html><meta charset="utf-8"><title>Talk</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#fbfaf6;color:#292929;font:17px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif">
<main style="max-width:420px;padding:24px"><h1 style="font:italic 450 44px/1.05 Georgia,serif;letter-spacing:-.04em;margin:0 0 10px">${title}</h1><p style="color:#74716c;margin:0">${body}</p></main>`;

let active = null;

/** Resolves { ok, token } or { ok: false, message, cancelled? }. */
function signInWithBrowser(serverUrl, openExternal) {
  cancel();
  const base = serverUrl.replace(/\/+$/, "");
  const state = crypto.randomBytes(18).toString("base64url");
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, "http://127.0.0.1");
      if (url.pathname !== "/callback") return res.writeHead(404).end();
      if (url.searchParams.get("state") !== state) {
        res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" }).end(done("That didn't work.", "Go back to the Talk app and try again."));
        return;
      }
      try {
        const r = await fetch(`${base}/api/desktop/exchange`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: url.searchParams.get("code"), label: label() }),
        });
        const json = await r.json().catch(() => ({}));
        if (!r.ok || !json.token) throw new Error(json.error || "Talk didn't accept the sign-in.");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(done("You're connected.", "You can close this tab. Talk will listen in the background."));
        finish({ ok: true, token: json.token });
      } catch (err) {
        res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" }).end(done("That didn't work.", "Go back to the Talk app and try again."));
        finish({ ok: false, message: err.message });
      }
    });
    const timer = setTimeout(() => finish({ ok: false, message: "Sign-in timed out. Try again." }), TIMEOUT_MS);
    function finish(result) {
      clearTimeout(timer);
      server.close();
      if (active?.server === server) active = null;
      resolve(result);
    }
    active = { server, finish };
    server.on("error", (err) => finish({ ok: false, message: `Couldn't start sign-in: ${err.message}` }));
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      openExternal(`${base}/desktop/connect?port=${port}&state=${state}`);
    });
  });
}

function cancel() {
  active?.finish({ ok: false, cancelled: true, message: "" });
}

async function signInWithPassword({ serverUrl, email, password }) {
  try {
    const r = await fetch(`${serverUrl.replace(/\/+$/, "")}/api/desktop/signin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, label: label() }),
    });
    const json = await r.json().catch(() => ({}));
    return r.ok && json.token ? { ok: true, token: json.token } : { ok: false, message: json.error || `Talk said no (${r.status}).` };
  } catch {
    return { ok: false, message: "Couldn't reach Talk. Check the address and your internet connection." };
  }
}

async function serverInfo(serverUrl) {
  try {
    const r = await fetch(`${serverUrl.replace(/\/+$/, "")}/api/desktop/signin`);
    const json = await r.json();
    return { ok: json.app === "talk", accounts: Boolean(json.accounts) };
  } catch {
    return { ok: false, accounts: true };
  }
}

module.exports = { signInWithBrowser, signInWithPassword, serverInfo, cancel };
