const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Settings, SERVER } = require("../src/settings.cjs");

function withSaved(saved, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "talk-settings-"));
  if (saved) fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify(saved));
  try {
    fn(new Settings(dir), dir);
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
}

test("the server is always Talk's own", () => {
  assert.strictEqual(SERVER, (process.env.TALK_SERVER_URL || "https://talk.estifanos.dev").replace(/\/+$/, ""));
  withSaved(null, (s) => {
    assert.strictEqual(s.get("serverUrl"), SERVER);
    assert.strictEqual(s.isConfigured(), false);
    s.update({ serverUrl: "https://elsewhere.example", token: "talk_k" });
    assert.strictEqual(s.get("serverUrl"), SERVER, "the window can't change the server");
    assert.strictEqual(s.isConfigured(), true);
  });
});

test("an install signed in to Talk stays signed in", () => {
  withSaved({ serverUrl: `${SERVER}/`, token: "talk_k" }, (s) => {
    assert.strictEqual(s.get("token"), "talk_k");
    assert.strictEqual(s.isConfigured(), true);
  });
});

test("an install signed in before Talk moved to a new domain stays signed in", () => {
  withSaved({ serverUrl: "https://talk.estifanos.dev/", token: "talk_k" }, (s) => { // former address
    assert.strictEqual(s.get("serverUrl"), SERVER);
    assert.strictEqual(s.get("token"), process.env.TALK_SERVER_URL ? "" : "talk_k");
  });
});

test("a key for another server is dropped, so the person signs in again", () => {
  withSaved({ serverUrl: "https://elsewhere.example", token: "talk_k", callConsent: true }, (s) => {
    assert.strictEqual(s.get("serverUrl"), SERVER);
    assert.strictEqual(s.get("token"), "");
    assert.strictEqual(s.get("callConsent"), true, "other choices are kept");
  });
});
