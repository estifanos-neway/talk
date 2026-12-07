/**
 * Which other apps are using the microphone right now. Always-on dictation starts listening when one is (someone is
 * dictating into Slack, Notes, a browser…) and stops when none is. Talk's own processes are left out, so its own
 * recording never keeps itself going.
 *
 * Per platform, without native Node modules:
 * - Linux: PulseAudio / PipeWire's list of recording streams (`pactl -f json list source-outputs`).
 * - macOS 14.2+: a tiny Swift helper (native/mic-users.swift, built into the app) that asks Core Audio which
 *   processes have input running. Not yet checked on a real Mac: see docs/mac-checklist.md.
 * - Windows: the privacy settings' record of apps using the microphone (a LastUsedTimeStop of 0 means "in use now").
 *   Not yet checked on a real Windows machine.
 */
const { execFile } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const run = (cmd, args, timeout = 3000) =>
  new Promise((resolve) => execFile(cmd, args, { timeout, windowsHide: true }, (err, stdout) => resolve(err ? null : String(stdout))));

/** pactl's JSON list of recording streams -> [{ app, pid }]. */
function parsePactl(json) {
  let list;
  try {
    list = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter((o) => !o.corked) // a paused stream isn't listening
    .filter((o) => o.client !== null && o.client !== undefined && o.client !== "") // modules (loopbacks, echo cancel) aren't apps
    .map((o) => {
      const p = o.properties ?? {};
      return { app: String(p["application.name"] || p["application.process.binary"] || "Unknown app"), pid: Number(p["application.process.id"]) || null };
    })
    // Peak meters (pavucontrol, the desktop's volume applet) watch levels without recording anyone.
    .filter((u) => !/pavucontrol|volume control|gnome-shell|plasmashell|kmix/i.test(u.app));
}

/** `reg query …\ConsentStore\microphone /s` -> apps whose LastUsedTimeStop is 0 (using the mic now). */
function parseWindowsConsent(text) {
  const users = [];
  let key = null;
  for (const line of text.split(/\r?\n/)) {
    if (/^HKEY_/i.test(line.trim())) key = line.trim();
    const m = line.match(/LastUsedTimeStop\s+REG_QWORD\s+0x0+\s*$/i);
    if (m && key) {
      const last = key.split("\\").pop();
      // Packaged apps are named like "Microsoft.WindowsSoundRecorder_8wekyb3d8bbwe"; others as a path with # for \.
      const name = last.includes("#") ? path.basename(last.replace(/#/g, "\\").replace(/\\/g, "/"), ".exe") : last.split("_")[0].split(".").pop();
      users.push({ app: name, pid: null });
    }
  }
  return users;
}

/** The Swift helper's output: one JSON object per line, { pid, bundleId, name }. */
function parseMacHelper(text) {
  return text
    .split("\n")
    .map((l) => {
      try {
        const o = JSON.parse(l);
        return { app: String(o.name || o.bundleId || "Unknown app"), pid: Number(o.pid) || null, bundleId: String(o.bundleId || "") };
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

/**
 * Returns [{ app, pid }] for apps other than Talk using a microphone, or null when this computer can't tell (then
 * dictation stays off rather than guessing).
 */
async function micUsers({ ownPids = [], helperPath } = {}) {
  let users = null;
  if (process.platform === "linux") {
    const out = await run("pactl", ["-f", "json", "list", "source-outputs"]);
    users = out === null ? null : parsePactl(out);
  } else if (process.platform === "darwin") {
    if (!helperPath || !fs.existsSync(helperPath)) return null;
    const out = await run(helperPath, []);
    users = out === null ? null : parseMacHelper(out);
  } else if (process.platform === "win32") {
    const out = await run("reg", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone", "/s"]);
    users = out === null ? null : parseWindowsConsent(out);
  }
  if (!users) return null;
  const own = new Set(ownPids);
  return users.filter((u) => !(u.pid && own.has(u.pid)) && !isTalk(u) && !isSystemListener(u));
}

/**
 * Parts of macOS that keep the mic open all the time without anyone dictating: "Hey Siri" / "Siri" wake-word
 * listening (CoreSpeech, corespeechd) and Sound Recognition (heard). Counting them made dictation listen nonstop, with
 * the mic indicator on, on every Mac with Siri listening turned on.
 */
const isSystemListener = (u) => /^com\.apple\.(corespeech|corespeechd|accessibility\.heard|hearingd)\b/i.test(u.bundleId || u.app) || /^(corespeechd|heard)$/i.test(u.app);

/**
 * Talk itself, by name or bundle id. Its microphone is opened by helper processes ("Talk Helper", "Talk Helper
 * (Renderer)", bundle id app.talk.desktop.helper…), which must never count as another app: dictation would then keep
 * itself listening (and the mic indicator on) after the real app stopped.
 */
const isTalk = (u) => /^(talk|electron)( helper\b.*)?$/i.test(u.app.trim()) || /^(app\.talk\.desktop|com\.github\.electron)(\.|$)/i.test(u.bundleId || "");

module.exports = { micUsers, isTalk, isSystemListener, parsePactl, parseWindowsConsent, parseMacHelper };
