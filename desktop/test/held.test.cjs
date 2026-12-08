const test = require("node:test");
const assert = require("node:assert");
const { HeldCalls, minutesLeft } = require("../src/held.cjs");

function fakeSettings() {
  const values = { serverUrl: "https://talk.test/", token: "k", heldCalls: [] };
  return { get: (k) => values[k], update: (p) => Object.assign(values, p), values };
}

test("remembers held calls, soonest first, and forgets them once checking starts", () => {
  let now = 1_000_000;
  const settings = fakeSettings();
  const held = new HeldCalls({ settings, now: () => now });
  held.add({ id: "b", topic: "Later", startsAt: new Date(now + 50 * 60_000).toISOString(), url: "u/b" });
  held.add({ id: "a", topic: "Sooner", startsAt: new Date(now + 10 * 60_000).toISOString(), url: "u/a" });
  held.add({ id: "c", topic: "Already started", startsAt: new Date(now - 1).toISOString(), url: "u/c" });
  assert.deepStrictEqual(held.list().map((c) => c.id), ["a", "b"]);
  now += 11 * 60_000;
  assert.deepStrictEqual(held.list().map((c) => c.id), ["b"]);
  assert.deepStrictEqual(settings.values.heldCalls.map((c) => c.id), ["b"]);
});

test("Remove deletes the call on the server with the computer's key and forgets it", async () => {
  const settings = fakeSettings();
  const calls = [];
  const held = new HeldCalls({ settings, fetch: async (url, opts) => (calls.push([url, opts]), { ok: true, status: 200 }) });
  held.add({ id: "x", topic: null, startsAt: new Date(Date.now() + 3600_000).toISOString(), url: "u/x" });
  await held.remove("x");
  assert.strictEqual(calls[0][0], "https://talk.test/api/sessions/x");
  assert.strictEqual(calls[0][1].method, "DELETE");
  assert.strictEqual(calls[0][1].headers.Authorization, "Bearer k");
  assert.deepStrictEqual(held.list(), []);
  assert.strictEqual(held.wasRemoved("x"), true);
});

test("a call whose hour is over is not mistaken for a removed one", () => {
  let now = 1_000_000;
  const held = new HeldCalls({ settings: fakeSettings(), now: () => now });
  held.add({ id: "y", topic: null, startsAt: new Date(now + 1000).toISOString(), url: "u/y" });
  now += 2000;
  assert.deepStrictEqual(held.list(), []);
  assert.strictEqual(held.wasRemoved("y"), false);
});

test("a failed Remove keeps the call listed", async () => {
  const settings = fakeSettings();
  const held = new HeldCalls({ settings, fetch: async () => ({ ok: false, status: 503 }) });
  held.add({ id: "x", topic: null, startsAt: new Date(Date.now() + 3600_000).toISOString(), url: "u/x" });
  await assert.rejects(held.remove("x"));
  assert.strictEqual(held.list().length, 1);
});

test("says the minutes left plainly", () => {
  assert.strictEqual(minutesLeft(30_000), "less than a minute");
  assert.strictEqual(minutesLeft(61_000), "2 min");
  assert.strictEqual(minutesLeft(42 * 60_000), "42 min");
});
