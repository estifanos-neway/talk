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

  // Settings window
  getSettings: () => ipcRenderer.invoke("settings:get"),
  saveSettings: (values) => ipcRenderer.invoke("settings:save", values),
  testConnection: (values) => ipcRenderer.invoke("settings:test", values),
  openExternal: (url) => ipcRenderer.invoke("app:open", url),
  signInWithBrowser: (serverUrl) => ipcRenderer.invoke("signin:browser", serverUrl),
  cancelSignIn: () => ipcRenderer.invoke("signin:cancel"),
  onSettingsChanged: (fn) => ipcRenderer.on("settings:changed", (_e, s) => fn(s)),
  consentTexts: () => ipcRenderer.invoke("consent:texts"),
  pendingQuestion: () => ipcRenderer.invoke("consent:pending"),
  onAsk: (fn) => ipcRenderer.on("consent:ask", (_e, question) => fn(question)),
  listAudioInputs: async () => {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === "audioinput").map((d) => d.label).filter(Boolean);
  },
});
