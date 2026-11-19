const { contextBridge, ipcRenderer } = require("electron");

// The only bridge between the app's windows and the main process.
contextBridge.exposeInMainWorld("talk", {
  // Recorder window
  onCommand: (fn) => ipcRenderer.on("recorder:command", (_e, cmd) => fn(cmd)),
  recordingStarted: (info) => ipcRenderer.send("recorder:started", info),
  recordingFinished: (data) => ipcRenderer.send("recorder:finished", data),
  recordingFailed: (message) => ipcRenderer.send("recorder:failed", message),
  log: (message) => ipcRenderer.send("recorder:log", message),

  // Settings window
  getSettings: () => ipcRenderer.invoke("settings:get"),
  saveSettings: (values) => ipcRenderer.invoke("settings:save", values),
  testConnection: (values) => ipcRenderer.invoke("settings:test", values),
  listAudioInputs: async () => {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === "audioinput").map((d) => d.label).filter(Boolean);
  },
});
