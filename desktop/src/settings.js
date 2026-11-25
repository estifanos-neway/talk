// The Talk window: connect with one key, then switches for what Talk does. Switches save as they're flipped.
const $ = (id) => document.getElementById(id);
const DEFAULT_SERVER = "https://talk.estifanos.dev";
let current = null;
let optOut = [];

const serverOf = () => ($("serverUrl").value.trim() || DEFAULT_SERVER).replace(/\/+$/, "");

function show(connected) {
  $("connect").hidden = connected;
  $("settings").hidden = !connected;
}

function setStatus(message, bad = false) {
  $("status").textContent = message;
  $("status").className = bad ? "bad" : "";
}

function flashSaved(message = "Saved.") {
  $("saved").textContent = message;
  clearTimeout(flashSaved.t);
  flashSaved.t = setTimeout(() => ($("saved").textContent = ""), 2000);
}

async function save(patch, message) {
  current = await window.talk.saveSettings({ ...current, ...patch });
  render();
  flashSaved(message);
}

function fillSelect(select, options, value, emptyLabel) {
  select.innerHTML = "";
  for (const [label, val] of [[emptyLabel, ""], ...options.map((o) => [o, o])]) {
    const opt = document.createElement("option");
    opt.textContent = label;
    opt.value = val;
    select.appendChild(opt);
  }
  if (value && !options.includes(value)) {
    const opt = document.createElement("option");
    opt.textContent = `${value} (not connected)`;
    opt.value = value;
    select.appendChild(opt);
  }
  select.value = value || "";
}

function renderOptOut() {
  const box = $("optOut");
  box.innerHTML = "";
  if (!optOut.length) {
    const none = document.createElement("span");
    none.className = "hint";
    none.textContent = "No apps yet.";
    box.appendChild(none);
  }
  for (const name of optOut) {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = name;
    const x = document.createElement("button");
    x.type = "button";
    x.textContent = "×";
    x.setAttribute("aria-label", `Listen in ${name} again`);
    x.onclick = () => save({ dictationOptOut: optOut.filter((n) => n !== name) }, `Talk can listen in ${name} again.`);
    chip.appendChild(x);
    box.appendChild(chip);
  }
}

function render() {
  const s = current;
  show(Boolean(s.serverUrl && s.token));
  $("serverName").textContent = s.serverUrl.replace(/^https?:\/\//, "");
  $("autoRecord").checked = s.autoRecord;
  $("recordCallAudio").checked = s.recordCallAudio;
  $("recordCallAudio").disabled = !s.autoRecord;
  $("dictation").checked = s.dictation;
  const paused = s.dictationPausedUntil > Date.now();
  $("dictationSub").textContent = paused
    ? `Paused until ${new Date(s.dictationPausedUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
    : "While another app uses your mic, never in calls";
  $("dictationSub").className = paused ? "sub on" : "sub";
  optOut = [...(s.dictationOptOut || [])];
  renderOptOut();
}

async function loadDevices() {
  let inputs = [];
  try {
    // Device names are only visible after microphone access is granted.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    inputs = await window.talk.listAudioInputs();
  } catch {
    // Without mic access, only the defaults are offered.
  }
  fillSelect($("micLabel"), inputs, current.micLabel, "System default");
  fillSelect($("callAudioDeviceLabel"), inputs, current.callAudioDeviceLabel, "System audio");
}

// --- Connect ---

$("connectForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const values = { serverUrl: serverOf(), token: $("token").value.trim() };
  $("connectButton").disabled = true;
  setStatus("Checking…");
  const check = await window.talk.testConnection(values);
  $("connectButton").disabled = false;
  if (!check.ok) return setStatus(check.message, true);
  setStatus("");
  await save(values, "Connected. Talk is ready.");
  loadDevices();
});

$("showServer").addEventListener("click", () => {
  $("serverBox").hidden = false;
  $("showServer").hidden = true;
  $("serverUrl").focus();
});

// Sign in with Talk: the browser does the signing in, the app receives its own key (see main.cjs).
$("browserSignIn").addEventListener("click", async () => {
  $("browserSignIn").disabled = true;
  $("waiting").hidden = false;
  $("browserHint").hidden = true;
  setStatus("");
  const r = await window.talk.signInWithBrowser(serverOf());
  $("browserSignIn").disabled = false;
  $("waiting").hidden = true;
  $("browserHint").hidden = false;
  if (!r.ok) return r.cancelled ? undefined : setStatus(r.message, true);
  await save({ serverUrl: serverOf(), token: r.token }, "Connected. Talk is ready.");
  loadDevices();
});
$("cancelWait").addEventListener("click", () => window.talk.cancelSignIn());

// Sign in right here: email (when the server has accounts) and password.
$("showPassword").addEventListener("click", async () => {
  $("passwordForm").hidden = false;
  $("connectForm").hidden = true;
  const info = await window.talk.serverInfo(serverOf());
  $("emailBox").hidden = info.ok && !info.accounts;
  ($("emailBox").hidden ? $("password") : $("email")).focus();
});
$("passwordForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("passwordButton").disabled = true;
  setStatus("Checking…");
  const r = await window.talk.signInWithPassword(serverOf(), $("email").value.trim(), $("password").value);
  $("passwordButton").disabled = false;
  if (!r.ok) return setStatus(r.message, true);
  setStatus("");
  $("password").value = "";
  await save({ serverUrl: serverOf(), token: r.token }, "Connected. Talk is ready.");
  loadDevices();
});

$("showKey").addEventListener("click", () => {
  $("connectForm").hidden = false;
  $("passwordForm").hidden = true;
  $("token").focus();
});

$("disconnect").addEventListener("click", () => {
  $("token").value = "";
  $("serverUrl").value = current.serverUrl === DEFAULT_SERVER ? "" : current.serverUrl;
  $("serverBox").hidden = !$("serverUrl").value;
  $("showServer").hidden = !$("serverBox").hidden;
  show(false);
});

// --- Switches and more ---

$("autoRecord").addEventListener("change", (e) => save({ autoRecord: e.target.checked }, e.target.checked ? "Talk will record your calls." : "Calls won't be recorded."));
$("recordCallAudio").addEventListener("change", (e) => save({ recordCallAudio: e.target.checked }));
$("dictation").addEventListener("change", (e) => save({ dictation: e.target.checked }, e.target.checked ? "Talk will learn from your dictation." : "Dictation is off."));
$("micLabel").addEventListener("change", (e) => save({ micLabel: e.target.value }));
$("callAudioDeviceLabel").addEventListener("change", (e) => save({ callAudioDeviceLabel: e.target.value }));
$("optOutAdd").addEventListener("click", () => {
  const name = $("optOutNew").value.trim();
  $("optOutNew").value = "";
  if (name && !optOut.some((n) => n.toLowerCase() === name.toLowerCase())) save({ dictationOptOut: [...optOut, name] }, `Talk won't listen in ${name}.`);
});

window.talk.onSettingsChanged((s) => {
  current = s;
  render();
});

(async () => {
  current = await window.talk.getSettings();
  $("serverUrl").value = current.serverUrl && current.serverUrl !== DEFAULT_SERVER ? current.serverUrl : "";
  $("serverBox").hidden = !$("serverUrl").value;
  $("showServer").hidden = !$("serverBox").hidden;
  $("serverUrl").placeholder = DEFAULT_SERVER;
  render();
  if (current.serverUrl && current.token) loadDevices();
})();
