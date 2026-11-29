// The Talk window: connect with one key, then switches for what Talk does. Switches save as they're flipped.
const $ = (id) => document.getElementById(id);
const DEFAULT_SERVER = "https://talk.estifanos.dev";
let current = null;
let optOut = [];
/** The consent question on screen ("call", "dictation") or null. */
let asking = null;

const serverOf = () => ($("serverUrl").value.trim() || DEFAULT_SERVER).replace(/\/+$/, "");

function show(connected) {
  $("connect").hidden = connected;
  $("settings").hidden = !connected || Boolean(asking);
  $("askCall").hidden = !connected || asking !== "call";
  $("askDictation").hidden = !connected || asking !== "dictation";
  document.body.classList.toggle("asking", connected && Boolean(asking));
}

/** The next set-up question still to ask, as in consent.cjs nextQuestion. */
function nextQuestion(s) {
  if (!s.serverUrl || !s.token) return null;
  if (!s.callConsentAsked) return "call";
  if (!s.dictationAsked) return "dictation";
  return null;
}

function ask(question) {
  asking = question;
  if (question === "call") {
    $("callCheck").checked = false;
    $("callAgree").disabled = true;
  }
  render();
  window.scrollTo(0, 0);
}

/** Fills the questions' words from consent.cjs (the app's copy of the site's wording). */
async function fillTexts() {
  const texts = await window.talk.consentTexts();
  const get = (path) => path.split(".").reduce((o, k) => o?.[k], texts);
  for (const el of document.querySelectorAll("[data-text]")) el.textContent = get(el.dataset.text) ?? "";
  for (const ul of document.querySelectorAll("[data-list]")) {
    ul.innerHTML = "";
    for (const line of get(ul.dataset.list) ?? []) {
      const li = document.createElement("li");
      li.textContent = line;
      ul.appendChild(li);
    }
  }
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
  $("autoRecord").checked = Boolean(s.autoRecord && s.callConsent);
  $("recordCallAudio").checked = s.recordCallAudio;
  $("recordCallAudio").disabled = !(s.autoRecord && s.callConsent);
  $("dictation").checked = Boolean(s.dictation && s.dictationConsent);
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
  const next = nextQuestion(current);
  if (next) ask(next);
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
  const next = nextQuestion(current);
  if (next) ask(next);
});
$("cancelWait").addEventListener("click", () => window.talk.cancelSignIn());

$("showKey").addEventListener("click", () => {
  $("connectForm").hidden = false;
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

$("autoRecord").addEventListener("change", (e) => {
  if (e.target.checked && !current.callConsent) return ask("call");
  save({ autoRecord: e.target.checked }, e.target.checked ? "Talk will record your calls." : "Calls won't be recorded.");
});
$("recordCallAudio").addEventListener("change", (e) => save({ recordCallAudio: e.target.checked }));
$("dictation").addEventListener("change", (e) => {
  if (e.target.checked && !current.dictationConsent) return ask("dictation");
  save({ dictation: e.target.checked }, e.target.checked ? "Talk will learn from your dictation." : "Dictation is off.");
});

// --- The consent questions ---

$("callCheck").addEventListener("change", (e) => ($("callAgree").disabled = !e.target.checked));
$("callAgree").addEventListener("click", async () => {
  if (!$("callCheck").checked) return;
  asking = null;
  await save({ callConsent: true, callConsentAsked: true, autoRecord: true }, "Talk will record your calls. It reminds you each time.");
  const next = nextQuestion(current);
  if (next) ask(next);
});
$("callDecline").addEventListener("click", async () => {
  asking = null;
  await save({ callConsentAsked: true }, "Calls won't be recorded. Turn it on here when you're ready.");
  const next = nextQuestion(current);
  if (next) ask(next);
});
$("dictationAgree").addEventListener("click", async () => {
  asking = null;
  await save({ dictation: true, dictationConsent: true, dictationAsked: true }, "Talk will learn from your dictation.");
});
$("dictationDecline").addEventListener("click", async () => {
  asking = null;
  await save({ dictation: false, dictationAsked: true }, "Dictation stays off.");
});
window.talk.onAsk((question) => ask(question));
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
  await fillTexts();
  current = await window.talk.getSettings();
  asking = await window.talk.pendingQuestion();
  $("serverUrl").value = current.serverUrl && current.serverUrl !== DEFAULT_SERVER ? current.serverUrl : "";
  $("serverBox").hidden = !$("serverUrl").value;
  $("showServer").hidden = !$("serverBox").hidden;
  $("serverUrl").placeholder = DEFAULT_SERVER;
  render();
  if (current.serverUrl && current.token) loadDevices();
})();
