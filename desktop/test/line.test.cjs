const test = require("node:test");
const assert = require("node:assert");
const { recordingLine } = require("../src/line.cjs");
const base = { recording: null, listeningIn: null, autoRecords: true, dictation: false, pending: 0, freePaused: false, now: 724_000 };

test("the line says what the recorder is doing", () => {
  assert.deepStrictEqual(recordingLine(base), { live: false, title: "Your next call is recorded for you", note: "Meet, Zoom, Teams, Slack huddles" });
  assert.strictEqual(recordingLine({ ...base, autoRecords: false }).title, "Your calls aren't recorded");
  assert.strictEqual(recordingLine({ ...base, listeningIn: "Notes" }).title, "Listening to your dictation in Notes");
});

test("a recording shows its time and the reminder to tell the others", () => {
  const line = recordingLine({ ...base, recording: { source: "meeting", startedAt: 0 } });
  assert.deepStrictEqual(line, { live: true, title: "Recording your call", time: "12:04", note: "Tell the others you're recording" });
  assert.strictEqual(recordingLine({ ...base, recording: { source: "dictation", startedAt: 0 } }).note, "");
});

test("recordings kept on this computer are named", () => {
  assert.strictEqual(recordingLine({ ...base, pending: 2 }).note, "2 recordings waiting to upload");
  assert.strictEqual(recordingLine({ ...base, pending: 1, freePaused: true }).note, "1 recording kept here: free recordings are paused");
});
