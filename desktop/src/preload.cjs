const { contextBridge, ipcRenderer } = require("electron");

// The only bridge between the app's windows and the main process.
contextBridge.exposeInMainWorld("talk", {
  // Recorder window
  onCommand: (fn) => ipcRenderer.on("recorder:command", (_e, cmd) => fn(cmd)),
  recordingStarted: (info) => ipcRenderer.send("recorder:started", info),
  recordingFinished: (data) => ipcRenderer.send("recorder:finished", data),
  recordingFailed: (message) => ipcRenderer.send("recorder:failed", message),
  log: (message) => ipcRenderer.send("recorder:log", message),
  dictationFinished: (data) => ipcRenderer.send("dictation:finished", data),
  dictationFailed: (message) => ipcRenderer.send("dictation:failed", message),

  // Talk's window: the recording line
  getLine: () => ipcRenderer.invoke("app:line"),
  onLine: (fn) => ipcRenderer.on("app:line", (_e, line) => fn(line)),
  onOffline: (fn) => ipcRenderer.on("app:offline", (_e, offline) => fn(offline)),
  stopRecording: (discard) => ipcRenderer.send("app:stop-recording", discard),
  openRecordingSettings: () => ipcRenderer.send("app:recording-settings"),
  closeRecordingSettings: () => ipcRenderer.send("app:close-recording-settings"),
  retry: () => ipcRenderer.send("app:retry"),

  // Set-up window and recording settings
  getSettings: () => ipcRenderer.invoke("settings:get"),
  saveSettings: (values) => ipcRenderer.invoke("settings:save", values),
  signInWithBrowser: () => ipcRenderer.invoke("signin:browser"),
  cancelSignIn: () => ipcRenderer.invoke("signin:cancel"),
  signOut: () => ipcRenderer.send("app:sign-out"),
  onSettingsChanged: (fn) => ipcRenderer.on("settings:changed", (_e, s) => fn(s)),
  consentTexts: () => ipcRenderer.invoke("consent:texts"),
  pendingQuestion: () => ipcRenderer.invoke("consent:pending"),
  onAsk: (fn) => ipcRenderer.on("consent:ask", (_e, question) => fn(question)),
  // The window takes the height of what it shows: the sign-in screen is tall, the call question a small pop-up.
  fitWindow: (height) => ipcRenderer.send("settings:fit", height),
  listAudioInputs: async () => {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === "audioinput").map((d) => d.label).filter(Boolean);
  },
});
