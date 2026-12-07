const test = require("node:test");
const assert = require("node:assert");
const { DictationTracker, HourBucket, allowed } = require("../src/dictation.cjs");
const { isSystemListener, isTalk, parsePactl, parseWindowsConsent, parseMacHelper } = require("../src/mic-activity.cjs");

const on = { ok: true, why: null };
const slack = [{ app: "Slack", pid: 10 }];

test("starts after the mic stays in use, stops after it stays free", () => {
  const t = new DictationTracker();
  assert.deepStrictEqual(t.update(slack, on), { event: null, app: null });
  assert.deepStrictEqual(t.update(slack, on), { event: "start", app: "Slack" });
  assert.strictEqual(t.update([], on).event, null); // a short gap doesn't end it
  assert.strictEqual(t.update(slack, on).event, null);
  t.update([], on);
  assert.deepStrictEqual(t.update([], on), { event: "stop", app: "Slack" });
});

test("never listens in an opted-out app", () => {
  const t = new DictationTracker();
  t.update(slack, on, ["slack"]);
  assert.strictEqual(t.update(slack, on, ["slack"]).event, null);
  // Another app using the mic at the same time still counts.
  t.update([...slack, { app: "Notes", pid: 11 }], on, ["Slack"]);
  assert.deepStrictEqual(t.update([...slack, { app: "Notes", pid: 11 }], on, ["Slack"]), { event: "start", app: "Notes" });
});

test("stops at once when turned off, paused or a call starts", () => {
  const now = 1_000_000;
  assert.deepStrictEqual(allowed({ enabled: false }, now), { ok: false, why: "off" });
  assert.deepStrictEqual(allowed({ enabled: true, pausedUntil: now + 1 }, now), { ok: false, why: "paused" });
  assert.deepStrictEqual(allowed({ enabled: true, pausedUntil: now - 1, callRecording: true }, now), { ok: false, why: "call" });
  const t = new DictationTracker();
  t.update(slack, on);
  t.update(slack, on);
  assert.deepStrictEqual(t.update(slack, allowed({ enabled: true, callRecording: true })), { event: "stop", app: "Slack" });
  // Unknown (the probe failed): treated as not listening.
  t.update(slack, on);
  t.update(slack, on);
  assert.strictEqual(t.update(null, on).event, "stop");
});

test("gathers snippets into one recording per hour", () => {
  const h = (hh, mm) => new Date(2026, 10, 25, hh, mm).getTime();
  const b = new HourBucket(h(14, 5));
  b.begin("Slack", h(14, 5));
  assert.strictEqual(b.due(h(14, 25)), false, "never mid-snippet");
  b.end(h(14, 6));
  b.begin("Notes", h(14, 10));
  b.end(h(14, 11));
  assert.strictEqual(b.recordedSec(h(14, 12)), 120);
  assert.strictEqual(b.due(h(14, 20)), false);
  assert.strictEqual(b.due(h(14, 31)), true, "quiet for 20 minutes");
  assert.strictEqual(b.due(h(15, 0)), true, "the hour is over");
  assert.strictEqual(b.topic(), "Dictation in Slack and Notes, 14:00");
  assert.strictEqual(b.worthUploading(h(14, 12)), true);
});

test("uploads when it reaches 25 minutes, even mid-snippet", () => {
  const b = new HourBucket(0);
  b.begin("Slack", 0);
  assert.strictEqual(b.due(24 * 60_000), false);
  assert.strictEqual(b.due(25 * 60_000), true);
  assert.strictEqual(new HourBucket(0).worthUploading(0), false);
});

test("reads which apps use the mic on Linux, Windows and macOS", () => {
  const pactl = JSON.stringify([
    { corked: false, client: "7", properties: { "application.name": "Slack", "application.process.id": "42" } },
    { corked: true, client: "8", properties: { "application.name": "Zoom", "application.process.id": "43" } },
    { corked: false, client: "9", properties: { "application.name": "PulseAudio Volume Control", "application.process.id": "44" } },
    { corked: false, client: null, owner_module: "39", properties: { "media.name": "Remapped stream" } },
  ]);
  assert.deepStrictEqual(parsePactl(pactl), [{ app: "Slack", pid: 42 }]);
  assert.deepStrictEqual(parsePactl("not json"), []);
  const reg = [
    "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone\\NonPackaged\\C:#Program Files#Slack#slack.exe",
    "    LastUsedTimeStart    REG_QWORD    0x1db3c",
    "    LastUsedTimeStop    REG_QWORD    0x0",
    "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone\\Microsoft.WindowsSoundRecorder_8wekyb3d8bbwe",
    "    LastUsedTimeStop    REG_QWORD    0x1db3d",
  ].join("\r\n");
  assert.deepStrictEqual(parseWindowsConsent(reg), [{ app: "slack", pid: null }]);
  assert.deepStrictEqual(parseMacHelper('{"pid":7,"bundleId":"com.apple.Notes","name":"Notes"}\n'), [{ app: "Notes", pid: 7, bundleId: "com.apple.Notes" }]);
});

test("Talk's own helper processes never count as another app using the mic", () => {
  for (const u of [{ app: "Talk" }, { app: "Talk Helper" }, { app: "Talk Helper (Renderer)" }, { app: "Electron Helper" }, { app: "x", bundleId: "app.talk.desktop.helper" }, { app: "x", bundleId: "app.talk.desktop" }])
    assert.strictEqual(isTalk(u), true, JSON.stringify(u));
  for (const u of [{ app: "Slack", bundleId: "com.tinyspeck.slackmacgap" }, { app: "Talkdesk" }, { app: "Notes", bundleId: "com.apple.Notes" }])
    assert.strictEqual(isTalk(u), false, JSON.stringify(u));
});

test("macOS's always-on listeners (Hey Siri, Sound Recognition) don't count as someone dictating", () => {
  // Seen on a real Mac: the Swift helper reports CoreSpeech by bundle id, with no app name.
  for (const u of parseMacHelper('{"pid":412,"bundleId":"com.apple.CoreSpeech","name":"com.apple.CoreSpeech"}\n')) assert.strictEqual(isSystemListener(u), true);
  for (const u of [{ app: "corespeechd" }, { app: "x", bundleId: "com.apple.corespeechd" }, { app: "x", bundleId: "com.apple.accessibility.heard" }])
    assert.strictEqual(isSystemListener(u), true, JSON.stringify(u));
  for (const u of [{ app: "Notes", bundleId: "com.apple.Notes" }, { app: "Siri", bundleId: "com.apple.siri" }, { app: "Slack", bundleId: "com.tinyspeck.slackmacgap" }])
    assert.strictEqual(isSystemListener(u), false, JSON.stringify(u));
});
