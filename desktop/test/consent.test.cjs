const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const consent = require("../src/consent.cjs");
const { Settings, DEFAULTS } = require("../src/settings.cjs");

test("nothing records until the person says yes", () => {
  assert.strictEqual(DEFAULTS.callConsent, false);
  assert.strictEqual(DEFAULTS.dictation, false);
  assert.strictEqual(DEFAULTS.dictationConsent, false);
  // Automatic recording on its own isn't enough: the person must agree to tell others first.
  assert.strictEqual(consent.autoRecordsCalls({ ...DEFAULTS, autoRecord: true }), false);
  assert.strictEqual(consent.autoRecordsCalls({ ...DEFAULTS, autoRecord: true, callConsent: true }), true);
  assert.strictEqual(consent.autoRecordsCalls({ ...DEFAULTS, autoRecord: false, callConsent: true }), false);
  assert.strictEqual(consent.dictationOn({ ...DEFAULTS, dictation: true }), false);
  assert.strictEqual(consent.dictationOn({ ...DEFAULTS, dictation: true, dictationConsent: true }), true);
});

test("asks the call question, then dictation, once each, after connecting", () => {
  const s = { ...DEFAULTS };
  assert.strictEqual(consent.nextQuestion(s), null); // not connected yet
  Object.assign(s, { serverUrl: "https://talk.example", token: "k" });
  assert.strictEqual(consent.nextQuestion(s), "call");
  s.callConsentAsked = true; // answered "Not now"
  assert.strictEqual(consent.nextQuestion(s), "dictation");
  s.dictationAsked = true;
  assert.strictEqual(consent.nextQuestion(s), null);
});

test("dictation that was on by default before the questions starts off", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "talk-settings-"));
  fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ serverUrl: "https://talk.example", token: "k", dictation: true, autoRecord: true }));
  const old = new Settings(dir);
  assert.strictEqual(old.get("dictation"), false);
  assert.strictEqual(consent.autoRecordsCalls(old.all()), false);
  // Once answered, the choice sticks.
  old.update({ dictation: true, dictationConsent: true, dictationAsked: true });
  assert.strictEqual(new Settings(dir).get("dictation"), true);
  fs.rmSync(dir, { recursive: true });
});

test("the app's words match the website's", () => {
  const site = fs.readFileSync(path.join(__dirname, "../../src/lib/legal/consent.ts"), "utf8");
  for (const text of [...consent.CALL.points, consent.CALL.checkbox, consent.CALL.whatToSay, consent.CALL_REMINDER.title, consent.CALL_REMINDER.body, consent.CALL_REMINDER.stopAction, ...consent.DICTATION.points])
    assert.ok(site.includes(JSON.stringify(text).slice(1, -1)), `not in src/lib/legal/consent.ts: ${text}`);
});
