const test = require("node:test");
const assert = require("node:assert");
const { findCall, CallTracker } = require("../src/detector.cjs");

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
