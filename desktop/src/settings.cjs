const fs = require("node:fs");
const path = require("node:path");

/** The Talk server. Fixed: only tests point the app elsewhere, through TALK_SERVER_URL. */
const SERVER = (process.env.TALK_SERVER_URL || "https://talk.estifanos.dev").replace(/\/+$/, "");

/** Addresses the same server had before: a key saved for one of them still works, so a move never signs anyone out. */
const FORMER_SERVERS = ["https://talk.estifanos.dev"]; // former address

const DEFAULTS = {
  /** Always SERVER (an address saved by an older version is replaced on start). */
  serverUrl: SERVER,
  /** This computer's own key, received through "Sign in with Talk" (signin.cjs). */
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
  /**
   * The person agreed to tell others on their calls (consent.cjs CALL). Calls are never recorded until this is true,
   * whatever autoRecord says.
   */
  callConsent: false,
  /** The call question was shown during set-up (answered either way). */
  callConsentAsked: false,
  /** Always-on dictation: listen while another app uses the mic (not during calls). Off until turned on. */
  dictation: false,
  /** The person turned dictation on through its own question (consent.cjs DICTATION). */
  dictationConsent: false,
  /** The dictation question was shown during set-up (answered either way). */
  dictationAsked: false,
  /** Apps dictation never listens in, by name (e.g. "Slack"). */
  dictationOptOut: [],
  /** Paused until this time (ms since 1970); 0 when not paused. */
  dictationPausedUntil: 0,
  /** The one-time "Talk is learning from your dictation" notice was shown. */
  dictationNoticeShown: false,
  /** The day (this computer's date) the last "feedback is ready" for dictation was shown: one a day at most. */
  dictationReadyDay: "",
  // The last day the app said a recording wasn't checked because the month's minutes are used.
  noMinutesDay: "",
  /** The server refused a recording because free recordings are paused, and the person was told. Off once one gets through. */
  freePaused: false,
  /** Calls uploaded and still in their hour before checking, so they can be removed from the menu (held.cjs). */
  heldCalls: [],
};

class Settings {
  constructor(dir) {
    this.file = path.join(dir, "settings.json");
    this.values = { ...DEFAULTS };
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, "utf8"));
      Object.assign(this.values, saved);
      // Settings from before the consent questions: dictation was on by default then, which isn't consent, so it
      // starts off and the person is asked.
      if (!("dictationConsent" in saved)) this.values.dictation = false;
    } catch {
      // First run: defaults.
    }
    // A key from another server (older versions let people pick one) doesn't work here: sign in again.
    const saved = this.values.serverUrl && this.values.serverUrl.replace(/\/+$/, "");
    const ours = saved === SERVER || (!process.env.TALK_SERVER_URL && FORMER_SERVERS.includes(saved));
    if (saved && !ours) Object.assign(this.values, { token: "" });
    this.values.serverUrl = SERVER;
    // Tests preset a key through the environment.
    if (process.env.TALK_API_TOKEN) this.values.token = process.env.TALK_API_TOKEN;
    if (process.env.TALK_CALL_AUDIO_DEVICE) this.values.callAudioDeviceLabel = process.env.TALK_CALL_AUDIO_DEVICE;
    if (process.env.TALK_MIN_CALL_SECONDS) this.values.minCallSeconds = Number(process.env.TALK_MIN_CALL_SECONDS);
    if (process.env.TALK_DICTATION === "0") Object.assign(this.values, { dictation: false, dictationAsked: true });
    // Test machines answer the set-up questions up front (the person running them is the one being recorded).
    if (process.env.TALK_CALL_CONSENT === "1") Object.assign(this.values, { callConsent: true, callConsentAsked: true });
    if (process.env.TALK_DICTATION === "1") Object.assign(this.values, { dictation: true, dictationConsent: true, dictationAsked: true });
  }

  get(key) {
    return this.values[key];
  }

  all() {
    return { ...this.values };
  }

  update(patch) {
    for (const key of Object.keys(patch)) if (key in DEFAULTS && key !== "serverUrl") this.values[key] = patch[key];
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.values, null, 2));
    return this.all();
  }

  isConfigured() {
    return Boolean(this.values.token);
  }
}

module.exports = { Settings, DEFAULTS, SERVER };
