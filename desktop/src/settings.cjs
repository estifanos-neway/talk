const fs = require("node:fs");
const path = require("node:path");

const DEFAULTS = {
  /** Address of the Talk web app, e.g. https://talk.example.com */
  serverUrl: "",
  /** Key from the web app's "Desktop app" page. */
  token: "",
  /** Start and stop recording automatically when a call is detected. */
  autoRecord: true,
  /** Record the call audio (other people) as a second track, for context. */
  recordCallAudio: true,
  /** Microphone to use; empty means the system default. Matched by label. */
  micLabel: "",
  /**
   * Where to get call audio from when system-audio capture isn't available (Linux, or Macs where it fails):
   * an input device such as BlackHole or a PulseAudio monitor, matched by label. Empty means system audio.
   */
  callAudioDeviceLabel: "",
  /** Calls shorter than this aren't uploaded (accidental joins). */
  minCallSeconds: 60,
  /** Always-on dictation: listen while another app uses the mic (not during calls). */
  dictation: true,
  /** Apps dictation never listens in, by name (e.g. "Slack"). */
  dictationOptOut: [],
  /** Paused until this time (ms since 1970); 0 when not paused. */
  dictationPausedUntil: 0,
  /** The one-time "Talk is learning from your dictation" notice was shown. */
  dictationNoticeShown: false,
};

class Settings {
  constructor(dir) {
    this.file = path.join(dir, "settings.json");
    this.values = { ...DEFAULTS };
    try {
      Object.assign(this.values, JSON.parse(fs.readFileSync(this.file, "utf8")));
    } catch {
      // First run: defaults.
    }
    // Test and managed setups can preset values through the environment.
    if (process.env.TALK_SERVER_URL) this.values.serverUrl = process.env.TALK_SERVER_URL;
    if (process.env.TALK_API_TOKEN) this.values.token = process.env.TALK_API_TOKEN;
    if (process.env.TALK_CALL_AUDIO_DEVICE) this.values.callAudioDeviceLabel = process.env.TALK_CALL_AUDIO_DEVICE;
    if (process.env.TALK_MIN_CALL_SECONDS) this.values.minCallSeconds = Number(process.env.TALK_MIN_CALL_SECONDS);
    if (process.env.TALK_DICTATION === "0") this.values.dictation = false;
  }

  get(key) {
    return this.values[key];
  }

  all() {
    return { ...this.values };
  }

  update(patch) {
    for (const key of Object.keys(patch)) if (key in DEFAULTS) this.values[key] = patch[key];
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.values, null, 2));
    return this.all();
  }

  isConfigured() {
    return Boolean(this.values.serverUrl && this.values.token);
  }
}

module.exports = { Settings, DEFAULTS };
