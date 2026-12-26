const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { Uploader } = require("../src/uploader.cjs");

/** A server that gives these answers in turn, and an uploader talking to it. */
async function against(answers, run) {
  const server = http.createServer((req, res) => {
    req.resume().on("end", () => {
      const [status, body] = answers.shift();
      res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    });
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "talk-uploader-"));
  const seen = { uploaded: [], noMinutes: [], paused: 0 };
  const settings = { isConfigured: () => true, get: (k) => (k === "token" ? "t" : `http://127.0.0.1:${server.address().port}`) };
  const app = new Uploader({ dir, settings, log: () => {}, onUploaded: (s) => seen.uploaded.push(s.id), onNoMinutes: (m) => seen.noMinutes.push(m), onPaused: () => seen.paused++ });
  try {
    await run(app, seen);
  } finally {
    server.closeAllConnections();
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const clip = { mic: Buffer.from("x"), others: null, source: "dictation" };

test("a recording refused because the minutes are used is dropped, and the app is told why", () =>
  against([[402, { error: "You've used your 60 free minutes for this month." }]], async (app, seen) => {
    await app.enqueue(clip);
    assert.equal(app.pendingCount(), 0);
    assert.deepEqual(seen.noMinutes, ["You've used your 60 free minutes for this month."]);
  }));

test("a recording refused only for now waits on the computer and goes later", () =>
  against([[429, { error: "Too many." }], [202, { id: "s1" }]], async (app, seen) => {
    await app.enqueue(clip);
    assert.equal(app.pendingCount(), 1);
    await app.flush();
    assert.equal(app.pendingCount(), 0);
    assert.deepEqual(seen, { uploaded: ["s1"], noMinutes: [], paused: 0 });
  }));

test("while free recordings are paused a recording is kept, the app is told, and it goes when they're open", () =>
  against([[503, { error: "Free checks are paused.", limit: { code: "busy" } }], [503, { error: "Down." }], [202, { id: "s1" }]], async (app, seen) => {
    await app.enqueue(clip);
    assert.equal(app.pendingCount(), 1);
    await app.flush(); // the server is only down: not a pause
    assert.equal(seen.paused, 1);
    await app.flush();
    assert.equal(app.pendingCount(), 0);
    assert.deepEqual(seen.uploaded, ["s1"]);
  }));
