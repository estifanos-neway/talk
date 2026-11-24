const $ = (id) => document.getElementById(id);
const status = $("status");

function setStatus(message, ok) {
  status.textContent = message;
  status.className = ok === undefined ? "" : ok ? "ok" : "bad";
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

let optOut = [];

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
    x.onclick = () => {
      optOut = optOut.filter((n) => n !== name);
      renderOptOut();
    };
    chip.appendChild(x);
    box.appendChild(chip);
  }
}

function showPaused(until) {
  const p = $("paused");
  p.hidden = !(until > Date.now());
  if (!p.hidden) p.textContent = `Paused until ${new Date(until).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`;
}

$("optOutAdd").addEventListener("click", () => {
  const name = $("optOutNew").value.trim();
  if (name && !optOut.some((n) => n.toLowerCase() === name.toLowerCase())) optOut.push(name);
  $("optOutNew").value = "";
  renderOptOut();
});

window.talk.onSettingsChanged((s) => {
  $("dictation").checked = s.dictation;
  optOut = [...s.dictationOptOut];
  renderOptOut();
  showPaused(s.dictationPausedUntil);
});

function values() {
  return {
    serverUrl: $("serverUrl").value.trim(),
    token: $("token").value.trim(),
    autoRecord: $("autoRecord").checked,
    recordCallAudio: $("recordCallAudio").checked,
    micLabel: $("micLabel").value,
    callAudioDeviceLabel: $("callAudioDeviceLabel").value,
    dictation: $("dictation").checked,
    dictationOptOut: optOut,
  };
}

async function load() {
  const s = await window.talk.getSettings();
  $("serverUrl").value = s.serverUrl;
  $("token").value = s.token;
  $("autoRecord").checked = s.autoRecord;
  $("recordCallAudio").checked = s.recordCallAudio;
  $("dictation").checked = s.dictation;
  optOut = [...(s.dictationOptOut || [])];
  renderOptOut();
  showPaused(s.dictationPausedUntil);
  let inputs = [];
  try {
    // Device names are only visible after microphone access is granted.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    inputs = await window.talk.listAudioInputs();
  } catch {
    setStatus("Allow microphone access to choose a device.", false);
  }
  fillSelect($("micLabel"), inputs, s.micLabel, "System default");
  fillSelect($("callAudioDeviceLabel"), inputs, s.callAudioDeviceLabel, "System audio");
}

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const v = values();
  const check = await window.talk.testConnection(v);
  await window.talk.saveSettings(v);
  setStatus(check.ok ? "Saved. Talk is ready." : `Saved, but: ${check.message}`, check.ok);
});

$("test").addEventListener("click", async () => {
  setStatus("Checking…");
  const check = await window.talk.testConnection(values());
  setStatus(check.message, check.ok);
});

load();
