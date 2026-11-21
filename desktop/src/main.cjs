/**
 * Talk desktop app: lives in the menu bar / system tray, notices calls, records the user's mic and the
 * call audio as two tracks, and uploads them to the Talk server for analysis.
 */
const { app, BrowserWindow, Menu, Notification, Tray, desktopCapturer, ipcMain, nativeImage, session, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { CallTracker, findCall } = require("./detector.cjs");
const { Settings } = require("./settings.cjs");
const { Uploader } = require("./uploader.cjs");

const TEST = process.env.TALK_TEST === "1";
const POLL_MS = TEST ? 1000 : 5000;
const RETRY_MS = 5 * 60 * 1000;

if (process.env.TALK_USER_DATA) app.setPath("userData", process.env.TALK_USER_DATA);
// macOS 13+: let screen capture include system audio (ScreenCaptureKit). Ignored elsewhere.
app.commandLine.appendSwitch("enable-features", "MacLoopbackAudioForScreenShare,MacSckSystemAudioLoopbackOverride");

if (!app.requestSingleInstanceLock()) app.quit();

let tray = null;
let recorderWin = null;
let settingsWin = null;
let settings = null;
let uploader = null;
const tracker = new CallTracker(TEST ? { startAfter: 2, stopAfter: 2 } : { startAfter: 2, stopAfter: 3 });

/** What's happening right now; drives the tray menu. */
const state = {
  recording: null, // { app, title, source, startedAt, auto, callAudio }
  lastMessage: "",
};

function log(message) {
  const line = `[talk] ${new Date().toISOString()} ${message}`;
  console.log(line);
  try {
    fs.appendFileSync(path.join(app.getPath("userData"), "talk.log"), line + "\n");
  } catch {
    // Logging must never break recording.
  }
}

function asset(name) {
  return path.join(__dirname, "..", "assets", name);
}

function trayImage() {
  if (state.recording) return nativeImage.createFromPath(asset("tray-recording.png"));
  const img = nativeImage.createFromPath(asset(process.platform === "darwin" ? "trayTemplate.png" : "tray.png"));
  if (process.platform === "darwin") img.setTemplateImage(true);
  return img;
}

function formatElapsed(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function refreshTray() {
  if (!tray) return;
  tray.setImage(trayImage());
  const configured = settings.isConfigured();
  const r = state.recording;
  const status = !configured
    ? "Not connected: open Settings"
    : r
      ? `Recording ${r.title} (${formatElapsed(Date.now() - r.startedAt)})`
      : settings.get("autoRecord")
        ? "Waiting for a call"
        : "Automatic recording is off";
  const pending = uploader.pendingCount();

  tray.setToolTip(`Talk: ${status}`);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: status, enabled: false },
      ...(pending ? [{ label: `${pending} recording${pending > 1 ? "s" : ""} waiting to upload`, enabled: false }] : []),
      { type: "separator" },
      r
        ? { label: "Stop and analyse", click: () => stopRecording("manual") }
        : { label: "Record this call now", enabled: configured, click: () => startRecording({ app: "Call", title: "Call", source: "meeting", auto: false }) },
      ...(r ? [] : [{ label: "Record just my voice", enabled: configured, click: () => startRecording({ app: "Voice", title: "Voice recording", source: "dictation", auto: false }) }]),
      ...(r ? [{ label: "Discard this recording", click: () => stopRecording("discard") }] : []),
      { type: "separator" },
      {
        label: "Record calls automatically",
        type: "checkbox",
        checked: settings.get("autoRecord"),
        click: (item) => {
          settings.update({ autoRecord: item.checked });
          refreshTray();
        },
      },
      { label: "Open Talk", enabled: configured, click: () => shell.openExternal(settings.get("serverUrl")) },
      { label: "Settings…", click: openSettings },
      { type: "separator" },
      { label: "Quit Talk", click: () => app.quit() },
    ]),
  );
}

function notify(title, body, url) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, silent: true });
  if (url) n.on("click", () => shell.openExternal(url));
  n.show();
}

// --- Recording -----------------------------------------------------------------------------------

function startRecording({ app: appName, title, source, auto }) {
  if (state.recording || !recorderWin) return;
  state.recording = { app: appName, title, source, auto, startedAt: Date.now(), callAudio: false };
  log(`starting recording: ${appName} "${title}" (${auto ? "automatic" : "manual"})`);
  recorderWin.webContents.send("recorder:command", {
    type: "start",
    micLabel: settings.get("micLabel"),
    callAudioDeviceLabel: settings.get("callAudioDeviceLabel"),
    recordCallAudio: source === "meeting" && settings.get("recordCallAudio"),
  });
  refreshTray();
}

function stopRecording(reason) {
  if (!state.recording) return;
  log(`stopping recording (${reason})`);
  state.recording.discard = reason === "discard";
  recorderWin.webContents.send("recorder:command", { type: "stop" });
}

ipcMain.on("recorder:started", (_e, info) => {
  if (state.recording) state.recording.callAudio = info.callAudio;
  log(`recording started (call audio: ${info.callAudio ? "yes" : "no"})`);
  refreshTray();
});

ipcMain.on("recorder:failed", (_e, message) => {
  log(`recording failed: ${message}`);
  notify("Talk couldn't record", message);
  state.recording = null;
  refreshTray();
});

ipcMain.on("recorder:log", (_e, message) => log(message));

ipcMain.on("recorder:finished", async (_e, data) => {
  const r = state.recording;
  state.recording = null;
  refreshTray();
  if (!r) return;
  if (r.discard) {
    log("recording discarded");
    return;
  }
  const minSec = r.source === "meeting" ? settings.get("minCallSeconds") : 20;
  if (data.durationSec < minSec) {
    log(`recording too short (${Math.round(data.durationSec)}s), not uploaded`);
    return;
  }
  log(`recording finished: ${Math.round(data.durationSec)}s, mic ${data.mic.byteLength} bytes, call audio ${data.others ? data.others.byteLength : 0} bytes`);
  const topic = r.source === "meeting" && r.app !== "Call" ? `${r.title} (${r.app})` : r.title === "Call" ? null : r.title;
  await uploader.enqueue({ mic: data.mic, others: data.others, topic, source: r.source, startedAt: data.startedAt });
  refreshTray();
});

// --- Call detection ------------------------------------------------------------------------------

async function pollForCalls() {
  if (!settings.isConfigured()) return;
  try {
    const sources = await desktopCapturer.getSources({ types: ["window"], thumbnailSize: { width: 0, height: 0 }, fetchWindowIcons: false });
    const call = findCall(sources.map((s) => s.name));
    const event = tracker.update(call);
    if (event === "start" && settings.get("autoRecord") && !state.recording) {
      startRecording({ app: call.app, title: call.title, source: "meeting", auto: true });
    } else if (event === "stop" && state.recording?.auto) {
      stopRecording("call ended");
    }
  } catch (err) {
    log(`call detection failed: ${err.message}`);
  }
}

// --- Results -------------------------------------------------------------------------------------

/** After an upload, waits for the analysis and tells the user when it's ready. */
async function watchSession({ id, url, topic }) {
  notify("Analysing your call", `${topic ?? "Your recording"} will be ready in about a minute.`, url);
  const base = settings.get("serverUrl").replace(/\/+$/, "");
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    try {
      const res = await fetch(`${base}/api/sessions/${id}`, { headers: { Authorization: `Bearer ${settings.get("token")}` } });
      const json = await res.json();
      if (json.status === "done") {
        log(`analysis ready: ${url}`);
        notify("Your feedback is ready", `See how you did in ${topic ?? "your recording"}.`, url);
        return;
      }
      if (json.status === "failed") {
        log(`analysis failed: ${json.error}`);
        notify("Talk couldn't analyse this call", json.error ?? "", url);
        return;
      }
    } catch {
      // Keep waiting; the server may be busy.
    }
  }
}

// --- Settings window -----------------------------------------------------------------------------

function openSettings() {
  if (settingsWin) return settingsWin.focus();
  settingsWin = new BrowserWindow({
    width: 520,
    height: 700,
    title: "Talk settings",
    resizable: false,
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true },
  });
  settingsWin.setMenuBarVisibility(false);
  settingsWin.loadFile(path.join(__dirname, "settings.html"));
  settingsWin.on("closed", () => (settingsWin = null));
}

ipcMain.handle("settings:get", () => settings.all());
ipcMain.handle("settings:save", (_e, values) => {
  const saved = settings.update(values);
  refreshTray();
  uploader.flush();
  return saved;
});
ipcMain.handle("settings:test", async (_e, { serverUrl, token }) => {
  try {
    const base = serverUrl.replace(/\/+$/, "");
    const res = await fetch(`${base}/api/health`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) return { ok: false, message: "The server rejected this key. Copy it again from the Desktop app page." };
    const json = await res.json().catch(() => null);
    if (res.ok && json?.app === "talk") return { ok: true, message: "Connected." };
    return { ok: false, message: `Unexpected response from the server (${res.status}). Check the address.` };
  } catch {
    return { ok: false, message: "Couldn't reach the server. Check the address and your internet connection." };
  }
});

// --- Startup -------------------------------------------------------------------------------------

app.whenReady().then(() => {
  settings = new Settings(app.getPath("userData"));
  uploader = new Uploader({ dir: app.getPath("userData"), settings, log, onUploaded: (s) => watchSession(s) });
  app.dock?.hide();

  // Allow the app's own windows to use the microphone and screen audio.
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(["media", "display-capture"].includes(permission) && wc.getURL().startsWith("file://")));
  session.defaultSession.setPermissionCheckHandler((wc, permission) => ["media", "display-capture"].includes(permission) && Boolean(wc?.getURL().startsWith("file://")));
  session.defaultSession.setDisplayMediaRequestHandler(async (_req, cb) => {
    try {
      const [screen] = await desktopCapturer.getSources({ types: ["screen"] });
      cb({ video: screen, audio: "loopback" });
    } catch (err) {
      log(`screen audio unavailable: ${err.message}`);
      cb(null);
    }
  });

  recorderWin = new BrowserWindow({
    show: false,
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  recorderWin.loadFile(path.join(__dirname, "recorder.html"));

  tray = new Tray(trayImage());
  tray.on("click", () => tray.popUpContextMenu());
  refreshTray();

  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: true, openAsHidden: true });
  if (!settings.isConfigured()) openSettings();

  setInterval(pollForCalls, POLL_MS);
  setInterval(() => state.recording && refreshTray(), 1000); // keep the elapsed time fresh
  setInterval(() => uploader.flush(), RETRY_MS);
  // Check in now and then, so the web app can show that this computer is connected.
  const checkIn = () =>
    settings.isConfigured() &&
    fetch(`${settings.get("serverUrl").replace(/\/+$/, "")}/api/health`, { headers: { Authorization: `Bearer ${settings.get("token")}` } }).catch(() => {});
  checkIn();
  setInterval(checkIn, 5 * 60 * 1000);
  uploader.flush();
  log(`started (${app.getVersion()}, ${process.platform}); server ${settings.get("serverUrl") || "not set"}`);
});

// Closing the settings window shouldn't quit the app: it keeps running in the tray.
app.on("window-all-closed", () => {});
app.on("before-quit", () => {
  if (state.recording) stopRecording("quitting");
});
