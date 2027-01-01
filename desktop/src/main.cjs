/**
 * Talk desktop app: lives in the menu bar / system tray, notices calls, records the user's mic and the
 * call audio as two tracks, and uploads them to the Talk server for analysis.
 */
const { app, BrowserWindow, Menu, Notification, Tray, desktopCapturer, ipcMain, nativeImage, session, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { CallTracker, callAppUsingMic, findCall, findCallByMic } = require("./detector.cjs");
const { DictationTracker, HourBucket, allowed } = require("./dictation.cjs");
const { micUsers } = require("./mic-activity.cjs");
const signin = require("./signin.cjs");
const { Settings } = require("./settings.cjs");
const consent = require("./consent.cjs");
const { Uploader } = require("./uploader.cjs");
const { HeldCalls, minutesLeft } = require("./held.cjs");
const { TalkWindow } = require("./window.cjs");
const { recordingLine } = require("./line.cjs");
const { pageOf, placeFor } = require("./links.cjs");

const TEST = process.env.TALK_TEST === "1";
const POLL_MS = TEST ? 1000 : 5000;
const RETRY_MS = 5 * 60 * 1000;

if (process.env.TALK_USER_DATA) app.setPath("userData", process.env.TALK_USER_DATA);
// macOS 13+: let screen capture include system audio (ScreenCaptureKit). Ignored elsewhere.
app.commandLine.appendSwitch("enable-features", "MacLoopbackAudioForScreenShare,MacSckSystemAudioLoopbackOverride");

if (!app.requestSingleInstanceLock()) app.quit();

let tray = null;
let recorderWin = null;
/** The small window that sets the app up: sign in, then the consent questions. */
let setupWin = null;
/** Talk itself: the website's screens and the recording line (window.cjs). */
let talkWin = null;
let settings = null;
let uploader = null;
let heldCalls = null;
const tracker = new CallTracker(TEST ? { startAfter: 2, stopAfter: 2 } : { startAfter: 2, stopAfter: 3 });
// Tests shorten the quiet time before an hour's dictation is uploaded, and the minimum worth uploading.
const DICTATION_OPTS = {
  ...(process.env.TALK_DICTATION_IDLE_SEC ? { maxIdleSec: Number(process.env.TALK_DICTATION_IDLE_SEC) } : {}),
  ...(process.env.TALK_DICTATION_MIN_SEC ? { minRecordedSec: Number(process.env.TALK_DICTATION_MIN_SEC) } : {}),
};
const dictationTracker = new DictationTracker();

/** What's happening right now; drives the tray menu. */
const state = {
  recording: null, // { app, title, source, startedAt, auto, callAudio }
  lastMessage: "",
  /** This hour's dictation (a HourBucket), and whether this computer can tell when the mic is in use. */
  dictation: null,
  micKnown: true,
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
  if (state.recording || state.dictation?.listening) return nativeImage.createFromPath(asset("tray-recording.png"));
  const img = nativeImage.createFromPath(asset(process.platform === "darwin" ? "trayTemplate.png" : "tray.png"));
  if (process.platform === "darwin") img.setTemplateImage(true);
  return img;
}

function formatElapsed(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The recording line's words, from the same state as the tray menu. */
function currentLine() {
  return recordingLine({
    recording: state.recording,
    listeningIn: state.dictation?.listening ? dictationTracker.active : null,
    autoRecords: consent.autoRecordsCalls(settings.all()),
    dictation: consent.dictationOn(settings.all()),
    pending: uploader.pendingCount(),
    freePaused: settings.get("freePaused"),
    now: Date.now(),
  });
}

function refreshTray() {
  if (!tray) return;
  talkWin?.send("app:line", currentLine());
  tray.setImage(trayImage());
  const configured = settings.isConfigured();
  const r = state.recording;
  const d = state.dictation;
  const status = !configured
    ? "Not connected: open Talk"
    : r
      ? `Recording ${r.title} (${formatElapsed(Date.now() - r.startedAt)})`
      : d?.listening
        ? `Listening to your dictation in ${dictationTracker.active}`
        : consent.autoRecordsCalls(settings.all())
          ? "Waiting for a call"
          : consent.mayRecordCalls(settings.all())
            ? "Automatic recording is off"
            : "Call recording is off";
  const paused = settings.get("dictationPausedUntil") > Date.now();
  const dictationItems = [
    {
      label: "Learn from dictation",
      type: "checkbox",
      checked: consent.dictationOn(settings.all()),
      click: (item) => {
        // Turning it on the first time goes through its question, in the Talk window.
        if (item.checked && !settings.get("dictationConsent")) return askInWindow("dictation");
        settings.update({ dictation: item.checked });
        settingsChanged();
      },
    },
    ...(consent.dictationOn(settings.all())
      ? [
          paused
            ? { label: `Dictation paused until ${new Date(settings.get("dictationPausedUntil")).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}: resume`, click: () => pauseDictation(0) }
            : { label: "Pause dictation for an hour", click: () => pauseDictation(60 * 60 * 1000) },
          ...(d?.listening ? [{ label: `Never listen in ${dictationTracker.active}`, click: () => optOut(dictationTracker.active) }] : []),
        ]
      : []),
    ...(configured && consent.dictationOn(settings.all()) && !state.micKnown ? [{ label: "Dictation: this computer can't tell when the mic is in use", enabled: false }] : []),
  ];
  const pending = uploader.pendingCount();
  const waitsFor = settings.get("freePaused") ? "kept here: free recordings are paused" : "waiting to upload";
  // Calls the server holds for an hour before checking: each can still be removed from here.
  const held = heldCalls.list();
  const heldItems = held.length
    ? [
        { type: "separator" },
        { label: held.length === 1 ? "A call waits an hour before checking" : `${held.length} calls wait an hour before checking`, enabled: false },
        ...held.map((c) => ({
          label: `${c.topic || "Call"} · starts in ${minutesLeft(c.startsAt - Date.now())}`,
          submenu: [
            { label: "Open in Talk", click: () => openTalk(c.url) },
            { label: "Remove this call", click: () => removeHeld(c) },
          ],
        })),
      ]
    : [];

  tray.setToolTip(`Talk: ${status}`);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: status, enabled: false },
      ...(pending ? [{ label: `${pending} recording${pending > 1 ? "s" : ""} ${waitsFor}`, enabled: false }] : []),
      ...heldItems,
      { type: "separator" },
      r
        ? { label: r.source === "meeting" ? "Stop recording" : "Stop and analyse", click: () => stopRecording("manual") }
        : { label: "Record this call now", enabled: configured, click: () => startRecording({ app: "Call", title: "Call", source: "meeting", auto: false }) },
      ...(r ? [] : [{ label: "Record just my voice", enabled: configured, click: () => startRecording({ app: "Voice", title: "Voice recording", source: "dictation", auto: false }) }]),
      ...(r ? [{ label: r.source === "meeting" ? consent.CALL_REMINDER.stopAction : "Discard this recording", click: () => stopRecording("discard") }] : []),
      { type: "separator" },
      ...dictationItems,
      {
        label: "Record calls automatically",
        type: "checkbox",
        checked: consent.autoRecordsCalls(settings.all()),
        click: (item) => {
          // Recording calls needs the person's word that they will tell others, asked in the Talk window.
          if (item.checked && !settings.get("callConsent")) return askInWindow("call");
          settings.update({ autoRecord: item.checked });
          settingsChanged();
        },
      },
      { label: "Open Talk", click: () => openTalk() },
      { label: "Recording settings…", click: openRecordingSettings },
      { type: "separator" },
      { label: "Quit Talk", click: () => app.quit() },
    ]),
  );
}

function notify(title, body, url, { sound = false } = {}) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, silent: !sound });
  if (url) n.on("click", () => openTalk(url));
  n.show();
}

// --- Recording -----------------------------------------------------------------------------------

function startRecording({ app: appName, title, source, auto }) {
  if (state.recording || !recorderWin) return;
  // Calls are recorded only after the person agreed to tell the others (consent.cjs). Asked in the Talk window.
  if (source === "meeting" && !consent.mayRecordCalls(settings.all())) {
    if (!auto) askInWindow("call");
    return;
  }
  // A call takes over the mic: dictation pauses (its snippet so far is kept).
  if (state.dictation?.listening) endSnippet("a call started");
  dictationTracker.update([], { ok: false });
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
  // Every call recording: remind the person to tell the others, and how to stop.
  if (state.recording?.source === "meeting") notify(consent.CALL_REMINDER.title, consent.CALL_REMINDER.body);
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
    // By window title first (Meet in a browser, Zoom's meeting window); then by which call app has the mic open
    // (a Slack huddle has no window of its own, and macOS hides other apps' titles without Screen Recording access).
    let call = findCall(sources.map((s) => s.name));
    if (!call && consent.autoRecordsCalls(settings.all())) {
      call = findCallByMic(await micUsers({ ownPids: app.getAppMetrics().map((m) => m.pid), helperPath: micHelperPath() }));
    }
    const event = tracker.update(call);
    if (event === "start" && consent.autoRecordsCalls(settings.all()) && !state.recording) {
      startRecording({ app: call.app, title: call.title, source: "meeting", auto: true });
    } else if (event === "stop" && state.recording?.auto) {
      stopRecording("call ended");
    }
  } catch (err) {
    log(`call detection failed: ${err.message}`);
  }
}

// --- Always-on dictation -------------------------------------------------------------------------

function micHelperPath() {
  return app.isPackaged ? path.join(process.resourcesPath, "mic-users") : path.join(__dirname, "..", "native", "bin", "mic-users");
}

function settingsChanged() {
  refreshTray();
  sendToSettings("settings:changed", settings.all());
}

function pauseDictation(ms) {
  settings.update({ dictationPausedUntil: ms ? Date.now() + ms : 0 });
  log(ms ? `dictation paused for ${Math.round(ms / 60000)} minutes` : "dictation resumed");
  pollDictation();
  settingsChanged();
}

function optOut(appName) {
  if (!appName) return;
  settings.update({ dictationOptOut: [...new Set([...settings.get("dictationOptOut"), appName])] });
  log(`dictation: never in ${appName}`);
  pollDictation();
  settingsChanged();
}

function beginSnippet(appName) {
  if (!state.dictation) state.dictation = new HourBucket(Date.now(), DICTATION_OPTS);
  state.dictation.begin(appName, Date.now());
  log(`dictation snippet started (${appName})`);
  recorderWin.webContents.send("recorder:command", { type: "dict-resume", micLabel: settings.get("micLabel") });
  if (!settings.get("dictationNoticeShown")) {
    settings.update({ dictationNoticeShown: true });
    notify("Talk is learning from your dictation", "It listens only while another app is using your mic. Pause it or turn it off from the menu bar.");
  }
  refreshTray();
}

function endSnippet(reason) {
  if (!state.dictation?.listening) return;
  state.dictation.end(Date.now());
  log(`dictation snippet ended (${reason}); ${Math.round(state.dictation.recordedSec(Date.now()))}s this hour`);
  recorderWin.webContents.send("recorder:command", { type: "dict-pause" });
  refreshTray();
}

/** The hour's dictation is done: upload it if there's enough, else drop it. */
function finishHour() {
  const b = state.dictation;
  if (!b) return;
  if (b.listening) endSnippet("the hour's recording is full");
  state.dictation = null;
  const worth = b.worthUploading(Date.now());
  log(`dictation hour finished: ${Math.round(b.recordedSec(Date.now()))}s from ${b.apps.join(", ") || "nobody"}${worth ? "" : " (too short, not uploaded)"}`);
  finishingTopic = b.topic();
  recorderWin.webContents.send("recorder:command", { type: "dict-finish", discard: !worth });
}
/** The topic of the hour being handed over by the recorder window. */
let finishingTopic = null;

let polling = false;
async function pollDictation() {
  if (!settings?.isConfigured() || polling) return;
  polling = true;
  try {
    const gate = allowed({ enabled: consent.dictationOn(settings.all()), pausedUntil: settings.get("dictationPausedUntil"), callRecording: Boolean(state.recording) });
    const users = gate.ok ? await micUsers({ ownPids: app.getAppMetrics().map((m) => m.pid), helperPath: micHelperPath() }) : [];
    if (gate.ok && state.micKnown !== (users !== null)) {
      state.micKnown = users !== null;
      if (!state.micKnown) log("dictation: can't tell when the mic is in use on this computer");
      refreshTray();
    }
    // A call app using the mic is a call, recorded as one (pollForCalls), never as dictation.
    const callApps = consent.autoRecordsCalls(settings.all()) ? (users ?? []).filter((u) => callAppUsingMic([u])).map((u) => u.app) : [];
    const { event, app: appName } = dictationTracker.update(users, gate, [...settings.get("dictationOptOut"), ...callApps]);
    if (event === "start") beginSnippet(appName);
    else if (event === "stop") endSnippet(gate.ok ? `${appName} stopped using the mic` : gate.why);
    if (state.dictation?.due(Date.now())) finishHour();
  } catch (err) {
    log(`dictation check failed: ${err.message}`);
  } finally {
    polling = false;
  }
}

ipcMain.on("dictation:finished", async (_e, data) => {
  const topic = finishingTopic ?? "Dictation";
  finishingTopic = null;
  await uploader.enqueue({ mic: data.mic, others: null, topic, source: "dictation", startedAt: data.startedAt, quiet: true });
  refreshTray();
});

ipcMain.on("dictation:failed", (_e, message) => {
  log(`dictation failed: ${message}`);
  state.dictation = null;
  dictationTracker.update([], { ok: false });
  refreshTray();
});

// --- Results -------------------------------------------------------------------------------------

/** Today's date on this computer, e.g. "2026-12-19". */
const localDay = (at = new Date()) => `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;

/** After an upload, waits for the analysis and tells the user when it's ready. */
async function watchSession({ id, url, topic, quiet, startsAt }) {
  // Hourly dictation: one "feedback is ready" a day at most (TAL-78: someone who forgot the app should still hear
  // that Talk has something for them), the rest just shows up in Talk.
  if (quiet && settings.get("dictationReadyDay") === localDay()) return;
  const name = topic ?? "your call";
  if (startsAt) {
    // A call waits an hour on the server before checking, so the person can remove it first.
    heldCalls.add({ id, topic, startsAt, url });
    refreshTray();
    log(`call ${id} held until ${startsAt}: removable from the menu`);
    notify("Call saved", `Talk checks ${name} in an hour. If you don't want it included, remove it from the Talk menu before then.`, url);
    const until = Date.parse(startsAt);
    while (Date.now() < until) {
      await new Promise((r) => setTimeout(r, Math.min(60_000, Math.max(1000, until - Date.now()))));
      refreshTray(); // the minutes left in the menu
      if (heldCalls.wasRemoved(id)) return; // removed from the menu
    }
    refreshTray();
  } else if (!quiet) {
    notify("Analysing your call", `${topic ?? "Your recording"} will be ready in about a minute.`, url);
  }
  const base = settings.get("serverUrl").replace(/\/+$/, "");
  // Up to 30 minutes: a long dictation hour can take a while to check when others are in line.
  for (let i = 0; i < 360; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    try {
      const res = await fetch(`${base}/api/sessions/${id}`, { headers: { Authorization: `Bearer ${settings.get("token")}` } });
      if (res.status === 404) return; // removed on the website or the phone
      const json = await res.json();
      if (json.status === "done") {
        log(`analysis ready: ${url}`);
        if (quiet) {
          if (settings.get("dictationReadyDay") === localDay()) return;
          settings.update({ dictationReadyDay: localDay() });
          notify("Your feedback is ready", "Talk listened while you dictated. See what went well and what to work on next.", url, { sound: true });
        } else {
          notify("Your feedback is ready", `See how you did in ${name}.`, url, { sound: true });
        }
        return;
      }
      if (quiet) {
        if (json.status === "failed") return; // a dictation clip that couldn't be checked: no alarm for it
        continue;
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

/** The month's minutes are used, so a recording wasn't checked: said once a day, not for every dictation clip. */
function noMinutes(message) {
  if (settings.get("noMinutesDay") === localDay()) return;
  settings.update({ noMinutesDay: localDay() });
  const base = settings.get("serverUrl").replace(/\/+$/, "");
  notify("Your recording wasn't checked", message || "Your minutes for this month are used.", `${base}/pricing`);
}

/** Free recordings are paused: said once per pause. The recordings stay in the queue, which the menu shows. */
function recordingsPaused() {
  if (settings.get("freePaused")) return;
  settings.update({ freePaused: true });
  refreshTray();
  const base = settings.get("serverUrl").replace(/\/+$/, "");
  notify("Free recordings are paused", "Yours are kept on this computer and will be checked when they're open again.", `${base}/pricing`);
}

/** A recording got through, so a pause is over. */
function recordingAccepted(s) {
  if (settings.get("freePaused")) settings.update({ freePaused: false });
  refreshTray();
  return watchSession(s);
}

/** "Remove this call" in the menu: deleted on the server before it is checked (audio and recording, no minutes used). */
async function removeHeld(call) {
  try {
    await heldCalls.remove(call.id);
    log(`removed held call ${call.id}`);
    notify("Call removed", `${call.topic || "The call"} was deleted and won't be checked.`);
  } catch (err) {
    log(`couldn't remove call ${call.id}: ${err.message}`);
    notify("Talk couldn't remove the call", "Check your connection and try again, or remove it on the Talk website.", call.url);
  }
  refreshTray();
}

// --- Windows -------------------------------------------------------------------------------------

/** Signed out, or a consent question still to answer: the small window comes first. */
const needsSetup = () => !settings.isConfigured() || Boolean(consent.nextQuestion(settings.all()));

/** Opens Talk, on the page behind one of its addresses if given (a notification's recording). */
function openTalk(url) {
  if (url && placeFor(url, settings.get("serverUrl")) === "browser") return shell.openExternal(url);
  if (needsSetup()) return openSetup();
  talkWin.open(url ? pageOf(url, settings.get("serverUrl")) : undefined);
}

function openRecordingSettings() {
  if (needsSetup()) return openSetup();
  talkWin.open();
  talkWin.openSheet();
}

/** Opens one of the consent questions ("call" or "dictation"): in the recording settings, or while setting up. */
function askInWindow(question) {
  const alreadyOpen = setupWin || talkWin.sheet;
  if (!alreadyOpen) pendingQuestion = question;
  openRecordingSettings();
  if (alreadyOpen) sendToSettings("consent:ask", question);
  refreshTray();
}
let pendingQuestion = null;

function sendToSettings(channel, value) {
  setupWin?.webContents.send(channel, value);
  talkWin?.sheet?.webContents.send(channel, value);
}

function openSetup() {
  if (setupWin) return setupWin.focus();
  setupWin = new BrowserWindow({
    width: 480,
    height: 680,
    title: "Talk",
    resizable: false,
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true },
  });
  setupWin.setMenuBarVisibility(false);
  setupWin.loadFile(path.join(__dirname, "settings.html"));
  setupWin.on("closed", () => (setupWin = null));
  // Tests: save a picture of the window once it has drawn.
  if (process.env.TALK_SETTINGS_SHOT)
    setupWin.webContents.once("did-finish-load", () =>
      setTimeout(async () => fs.writeFileSync(process.env.TALK_SETTINGS_SHOT, (await setupWin.webContents.capturePage()).toPNG()), 1500),
    );
}

/** This computer forgets its key and the window forgets the account; the small window offers to sign in again. */
async function signOut() {
  settings.update({ token: "" });
  await talkWin.clear();
  log("signed out");
  settingsChanged();
  openSetup();
}

ipcMain.handle("app:line", () => ({ line: currentLine(), offline: talkWin.offline }));
ipcMain.on("app:stop-recording", (_e, discard) => stopRecording(discard ? "discard" : "manual"));
ipcMain.on("app:recording-settings", openRecordingSettings);
ipcMain.on("app:close-recording-settings", () => talkWin.closeSheet());
ipcMain.on("app:retry", () => talkWin.retry());
ipcMain.on("app:sign-out", signOut);

ipcMain.handle("settings:get", () => settings.all());
ipcMain.on("settings:fit", (e, height) => {
  if (!setupWin || setupWin.isDestroyed() || e.sender !== setupWin.webContents || !Number.isFinite(height)) return;
  setupWin.setContentSize(480, Math.max(180, Math.min(760, Math.round(height))), true);
});
ipcMain.handle("consent:texts", () => ({ call: consent.CALL, dictation: consent.DICTATION }));
// The question the window should open on: one asked from the menu, else the next set-up question.
ipcMain.handle("consent:pending", () => {
  const q = pendingQuestion ?? consent.nextQuestion(settings.all());
  pendingQuestion = null;
  return q;
});
ipcMain.handle("signin:browser", async () => {
  const result = await signin.signInWithBrowser(settings.get("serverUrl"), (url) => shell.openExternal(url));
  // Back from the browser: Talk comes to the front, so the person sees where to go on.
  if (result.ok) {
    app.focus({ steal: true });
    setupWin?.show();
  }
  return result;
});
ipcMain.handle("signin:cancel", () => signin.cancel());
ipcMain.handle("settings:save", (_e, values) => {
  const saved = settings.update(values);
  // Set up: the small window makes way for Talk.
  if (setupWin && !needsSetup()) {
    talkWin.open();
    setupWin.close();
  }
  refreshTray();
  pollDictation();
  uploader.flush();
  return saved;
});
// --- Startup -------------------------------------------------------------------------------------

app.whenReady().then(() => {
  settings = new Settings(app.getPath("userData"));
  heldCalls = new HeldCalls({ settings });
  // Keep the "starts in N min" of held calls current (also after a restart, when no upload is being watched).
  let heldShown = 0;
  setInterval(() => {
    const n = heldCalls.list().length;
    if (n || heldShown) refreshTray();
    heldShown = n;
  }, 60_000);
  uploader = new Uploader({ dir: app.getPath("userData"), settings, log, onUploaded: recordingAccepted, onNoMinutes: noMinutes, onPaused: recordingsPaused });
  // Mac: Talk shows in the Dock like any app (as well as in the menu bar); the Dock icon opens the Talk window.
  app.dock?.show();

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
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, backgroundThrottling: false, autoplayPolicy: "no-user-gesture-required" },
  });
  recorderWin.loadFile(path.join(__dirname, "recorder.html"));

  talkWin = new TalkWindow({ settings, log, onSignedOut: signOut });
  tray = new Tray(trayImage());
  tray.on("click", () => tray.popUpContextMenu());
  refreshTray();

  // Starting with the computer it stays in the menu bar; opened by the person it shows Talk.
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: true, openAsHidden: true, args: ["--hidden"] });
  const byItself = process.argv.includes("--hidden") || (process.platform === "darwin" && app.getLoginItemSettings().wasOpenedAtLogin);
  if (process.env.TALK_SETTINGS_SHOT) openSetup();
  else if (needsSetup() || !byItself) openTalk();

  setInterval(pollForCalls, POLL_MS);
  setInterval(pollDictation, POLL_MS);
  setInterval(() => state.recording && refreshTray(), 1000); // keep the elapsed time fresh
  setInterval(() => uploader.flush(), RETRY_MS);
  // Check in now and then, so the web app can show that this computer is connected.
  const checkIn = () =>
    settings.isConfigured() &&
    fetch(`${settings.get("serverUrl").replace(/\/+$/, "")}/api/health`, { headers: { Authorization: `Bearer ${settings.get("token")}` } }).catch(() => {});
  checkIn();
  setInterval(checkIn, 5 * 60 * 1000);
  uploader.flush();
  log(`started (${app.getVersion()}, ${process.platform}); server ${settings.get("serverUrl")}`);
});

app.on("activate", () => talkWin && openTalk());
// Opened again while it runs (Windows, Linux): show the window.
app.on("second-instance", () => talkWin && openTalk());

// Closing the window shouldn't quit the app: it keeps running in the tray.
app.on("window-all-closed", () => {});
app.on("before-quit", () => {
  if (state.recording) stopRecording("quitting");
  if (state.dictation) finishHour();
});
