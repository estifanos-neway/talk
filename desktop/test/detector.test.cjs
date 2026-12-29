const test = require("node:test");
const assert = require("node:assert");
const { findCall, findCallByMic, CallTracker } = require("../src/detector.cjs");

test("finds Google Meet tabs in common browsers", () => {
  assert.deepStrictEqual(findCall(["Meet - abc-defg-hij - Google Chrome"])?.app, "Google Meet");
  assert.strictEqual(findCall(["Meet – Weekly sync – Microsoft Edge"])?.title, "Weekly sync");
  assert.strictEqual(findCall(["Meet - abc-defg-hij"])?.title, "abc-defg-hij");
});

test("finds Zoom and Teams calls", () => {
  assert.strictEqual(findCall(["Zoom Meeting"])?.app, "Zoom");
  assert.strictEqual(findCall(["Sam Lee's Zoom Meeting"])?.app, "Zoom");
  assert.strictEqual(findCall(["Meeting with Sam | Microsoft Teams"])?.app, "Microsoft Teams");
  assert.strictEqual(findCall(["Weekly sync | Meeting | Microsoft Teams"])?.title, "Weekly sync");
});

test("ignores ordinary windows", () => {
  assert.strictEqual(findCall(["Inbox - Gmail - Google Chrome", "Zoom Workplace", "Chat | Microsoft Teams", "Meeting notes.docx - Word"]), null);
});

test("tracker debounces start and stop", () => {
  const t = new CallTracker({ startAfter: 2, stopAfter: 3 });
  const call = { app: "Zoom", title: "Zoom Meeting" };
  assert.strictEqual(t.update(call), null);
  assert.strictEqual(t.update(call), "start");
  assert.strictEqual(t.update(null), null); // brief window switch
  assert.strictEqual(t.update(call), null);
  assert.strictEqual(t.update(null), null);
  assert.strictEqual(t.update(null), null);
  assert.strictEqual(t.update(null), "stop");
});

test("a call app with the mic open is a call, even with no call window (Slack huddles)", () => {
  assert.strictEqual(findCallByMic([{ app: "Slack", bundleId: "com.tinyspeck.slackmacgap" }])?.app, "Slack");
  assert.strictEqual(findCallByMic([{ app: "Unknown app", bundleId: "com.tinyspeck.slackmacgap" }])?.app, "Slack");
  assert.strictEqual(findCallByMic([{ app: "zoom.us", bundleId: "us.zoom.xos" }])?.app, "Zoom");
  assert.strictEqual(findCallByMic([{ app: "Microsoft Teams", bundleId: "com.microsoft.teams2" }])?.app, "Microsoft Teams");
  assert.strictEqual(findCallByMic([{ app: "FaceTime" }])?.app, "FaceTime");
});

test("a browser or a notes app using the mic is not a call (it may be dictation)", () => {
  assert.strictEqual(findCallByMic([{ app: "Google Chrome", bundleId: "com.google.Chrome" }, { app: "Notes", bundleId: "com.apple.Notes" }]), null);
  assert.strictEqual(findCallByMic([]), null);
  assert.strictEqual(findCallByMic(null), null);
});
