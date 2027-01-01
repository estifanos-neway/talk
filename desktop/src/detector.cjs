/**
 * Spots active calls from window titles, so recording can start and stop on its own.
 * Works for any app whose call window has a recognisable title, including browser tabs
 * (the browser window's title is the active tab's title).
 */

const PATTERNS = [
  // Google Meet tab: "Meet - abc-defg-hij" or "Meet – Weekly sync"
  { app: "Google Meet", test: /^Meet\s[-–]\s(.+?)(?:\s[-–]\s(?:Google Chrome|Chromium|Microsoft Edge|Brave|Arc|Firefox|Safari).*)?$/i },
  { app: "Google Meet", test: /^(.+?)\s[-–]\sGoogle Meet\b/i },
  // Zoom desktop meeting window
  { app: "Zoom", test: /^(Zoom Meeting|Zoom Webinar)$/i },
  { app: "Zoom", test: /^(.+?)'s Zoom Meeting$/i },
  // Microsoft Teams call or meeting window: "Meeting with Sam | Microsoft Teams", "Call with Sam | Microsoft Teams"
  { app: "Microsoft Teams", test: /^((?:Meeting|Call|Meet now)\b.*?)\s\|\s.*Microsoft Teams/i },
  { app: "Microsoft Teams", test: /^(.+?)\s\|\s(?:Meeting|Call)\s\|\s.*Microsoft Teams/i },
  // Slack huddle
  { app: "Slack", test: /^(?:Slack\s[-|]\s)?(Huddle.*)$/i },
  // Webex, Whereby, Jitsi in a browser
  { app: "Webex", test: /^(.+?)\s[-–]\sWebex\b/i },
  { app: "Jitsi", test: /^(.+?)\s\|\sJitsi Meet/i },
];

/**
 * Call apps that use the microphone only for a call (a Slack huddle, a Zoom meeting, a FaceTime call). When one of
 * them has the mic open, that is a call, whatever its windows are called. Slack huddles live inside Slack's main
 * window, so on a Mac they were never seen by their title and were saved as dictation instead (2026-12-29).
 * Browsers are left out: a browser using the mic may be dictation into a web page, so Meet in a browser goes by its
 * tab title as before.
 */
const CALL_APPS = [
  { app: "Slack", test: /^(slack|com\.tinyspeck\.slackmacgap)$/i },
  { app: "Zoom", test: /^(zoom(\.us)?|us\.zoom\.xos|zoom meetings?)$/i },
  { app: "Microsoft Teams", test: /^(microsoft teams( \(work or school\))?|ms-teams|teams|com\.microsoft\.teams2?)$/i },
  { app: "Webex", test: /^(webex|cisco webex meetings|com\.cisco\.webexmeetingsapp|com\.webex\.meetingmanager)$/i },
  { app: "FaceTime", test: /^(facetime|com\.apple\.facetime)$/i },
  { app: "Discord", test: /^(discord|com\.hnc\.discord)$/i },
  { app: "WhatsApp", test: /^(whatsapp|net\.whatsapp\.whatsapp)$/i },
  { app: "Skype", test: /^(skype|com\.skype\.skype)$/i },
];

/** The call app among the apps using the mic ([{ app, bundleId? }]), or null. */
function callAppUsingMic(users) {
  for (const u of users ?? []) {
    for (const c of CALL_APPS) {
      if (c.test.test((u.app || "").trim()) || (u.bundleId && c.test.test(u.bundleId))) return c.app;
    }
  }
  return null;
}

/** A call from the apps using the mic, shaped like findCall's answer. */
function findCallByMic(users) {
  const app = callAppUsingMic(users);
  return app ? { app, title: app === "Slack" ? "Slack huddle or call" : `${app} call`, windowTitle: null } : null;
}

/** Returns the first call found among window titles, or null. */
function findCall(titles) {
  for (const title of titles) {
    for (const p of PATTERNS) {
      const m = title.match(p.test);
      if (m) return { app: p.app, title: cleanTitle(m[1] || title), windowTitle: title };
    }
  }
  return null;
}

function cleanTitle(t) {
  return t.replace(/\s+/g, " ").trim().slice(0, 120);
}

/**
 * Turns a stream of polls into start/stop events, with debouncing so a quick window switch doesn't
 * end a recording: a call must be seen `startAfter` polls in a row to start, and missing for `stopAfter` polls to stop.
 */
class CallTracker {
  constructor({ startAfter = 2, stopAfter = 3 } = {}) {
    this.startAfter = startAfter;
    this.stopAfter = stopAfter;
    this.seen = 0;
    this.missing = 0;
    this.active = null;
  }

  /** Feed the latest poll; returns "start", "stop" or null. */
  update(call) {
    if (call) {
      this.missing = 0;
      this.seen++;
      if (!this.active && this.seen >= this.startAfter) {
        this.active = call;
        return "start";
      }
    } else {
      this.seen = 0;
      if (this.active && ++this.missing >= this.stopAfter) {
        this.active = null;
        this.missing = 0;
        return "stop";
      }
    }
    return null;
  }
}

module.exports = { findCall, findCallByMic, callAppUsingMic, CallTracker, PATTERNS, CALL_APPS };
