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

function values() {
  return {
    serverUrl: $("serverUrl").value.trim(),
    token: $("token").value.trim(),
    autoRecord: $("autoRecord").checked,
    recordCallAudio: $("recordCallAudio").checked,
    micLabel: $("micLabel").value,
    callAudioDeviceLabel: $("callAudioDeviceLabel").value,
  };
}

async function load() {
  const s = await window.talk.getSettings();
  $("serverUrl").value = s.serverUrl;
  $("token").value = s.token;
  $("autoRecord").checked = s.autoRecord;
  $("recordCallAudio").checked = s.recordCallAudio;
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
  setStatus(check.ok ? "Saved. Talk is ready for your next call." : `Saved, but: ${check.message}`, check.ok);
});

$("test").addEventListener("click", async () => {
  setStatus("Checking…");
  const check = await window.talk.testConnection(values());
  setStatus(check.message, check.ok);
});

load();
