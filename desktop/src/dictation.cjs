/**
 * Always-on dictation: the rules, kept free of Electron so they can be tested.
 *
 * - Talk listens to your mic only while another app is using it (you're dictating, or talking to an assistant), and
 *   never during a call recording, while paused, or in an app you opted out of.
 * - Snippets are short, so they're gathered into one recording per clock hour: the recording pauses between
 *   snippets and is uploaded when the hour ends, when it reaches 25 minutes, or after 20 quiet minutes.
 * - On the server, dictation counts as weaker evidence than meetings.
 */

const DEFAULTS = {
  /** Polls a mic must be in use (or free) in a row before listening starts (or stops). */
  startAfter: 2,
  stopAfter: 2,
  /** Upload the hour's recording once it holds this much speech (the server takes at most 30 minutes). */
  maxRecordedSec: 25 * 60,
  /** …or once nothing new was added for this long. */
  maxIdleSec: 20 * 60,
  /** Snippets shorter than this in total aren't worth uploading. */
  minRecordedSec: 20,
};

/** Is dictation allowed right now, and if not, why (for the tray). */
function allowed({ enabled, pausedUntil, callRecording }, now = Date.now()) {
  if (!enabled) return { ok: false, why: "off" };
  if (pausedUntil && pausedUntil > now) return { ok: false, why: "paused" };
  if (callRecording) return { ok: false, why: "call" };
  return { ok: true, why: null };
}

const sameApp = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The app to listen for: the first one using the mic that isn't opted out. */
function pickApp(users, optOut = []) {
  return users.find((u) => !optOut.some((o) => sameApp(o, u.app))) ?? null;
}

/**
 * Turns polls into "start" / "stop" events, debounced like call detection: a brief blip doesn't start a snippet,
 * and a short gap doesn't end one.
 */
class DictationTracker {
  constructor(opts = {}) {
    this.o = { ...DEFAULTS, ...opts };
    this.seen = 0;
    this.missing = 0;
    this.active = null; // the app being listened to
  }

  /** users: other apps using the mic (or null if unknown); gate: allowed(). Returns { event, app }. */
  update(users, gate, optOut = []) {
    const app = gate.ok && users ? pickApp(users, optOut) : null;
    // Turned off, paused or a call started: stop at once, no debounce.
    if (!gate.ok || users === null) {
      this.seen = 0;
      if (this.active) {
        const was = this.active;
        this.active = null;
        return { event: "stop", app: was };
      }
      return { event: null, app: null };
    }
    if (app) {
      this.missing = 0;
      this.seen++;
      if (!this.active && this.seen >= this.o.startAfter) {
        this.active = app.app;
        return { event: "start", app: app.app };
      }
    } else {
      this.seen = 0;
      if (this.active && ++this.missing >= this.o.stopAfter) {
        const was = this.active;
        this.active = null;
        this.missing = 0;
        return { event: "stop", app: was };
      }
    }
    return { event: null, app: this.active };
  }
}

/** The clock hour a moment falls in, e.g. "2026-11-25T14". */
const hourOf = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}`;
};

/**
 * One hour's dictation: which apps, how much speech, when it last grew. Decides when to upload it.
 */
class HourBucket {
  constructor(now, opts = {}) {
    this.o = { ...DEFAULTS, ...opts };
    this.hour = hourOf(now);
    this.startedAt = now;
    this.recordedMs = 0;
    this.lastAddedAt = now;
    this.apps = [];
    this.snippetStart = null;
  }

  begin(app, now) {
    if (!this.apps.includes(app)) this.apps.push(app);
    this.snippetStart = now;
  }

  end(now) {
    if (this.snippetStart === null) return;
    this.recordedMs += Math.max(0, now - this.snippetStart);
    this.snippetStart = null;
    this.lastAddedAt = now;
  }

  get listening() {
    return this.snippetStart !== null;
  }

  /** Seconds of speech so far, including a snippet in progress. */
  recordedSec(now) {
    return (this.recordedMs + (this.snippetStart !== null ? now - this.snippetStart : 0)) / 1000;
  }

  /** Time to upload: the hour is over, it's long enough, or it has been quiet a while. Never mid-snippet, except when full. */
  due(now) {
    if (this.recordedSec(now) >= this.o.maxRecordedSec) return true;
    if (this.listening) return false;
    return hourOf(now) !== this.hour || (now - this.lastAddedAt) / 1000 >= this.o.maxIdleSec;
  }

  worthUploading(now) {
    return this.recordedSec(now) >= this.o.minRecordedSec;
  }

  /** The recording's topic, e.g. "Dictation in Slack and Notes, 14:00". */
  topic() {
    const at = new Date(this.startedAt);
    const time = `${String(at.getHours()).padStart(2, "0")}:00`;
    const apps = this.apps.length ? ` in ${this.apps.length > 1 ? `${this.apps.slice(0, -1).join(", ")} and ${this.apps.at(-1)}` : this.apps[0]}` : "";
    return `Dictation${apps}, ${time}`;
  }
}

module.exports = { DictationTracker, HourBucket, allowed, pickApp, hourOf, DEFAULTS };
