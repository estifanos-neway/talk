import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { desktopKey } from "../lib/desktop";
import { signedInLearner } from "../lib/learner";
import { recordingsOf, SITE, testEmail, usedSeconds } from "../lib/standins";

/**
 * The desktop app's own uploader (desktop/src/uploader.cjs) sends a recording, the site takes it, and the answer is
 * lost on the way back. The app sends it again; Talk must keep and charge it once (TAL-82).
 */
type Queue = { enqueue(r: object): Promise<void>; flush(): Promise<void>; pendingCount(): number };
const { Uploader } = createRequire(__filename)("../../desktop/src/uploader.cjs") as {
  Uploader: new (o: { dir: string; settings: object; log: () => void; onUploaded: (s: { id: string }) => void }) => Queue;
};
const VOICE = path.resolve(__dirname, "../fixtures/voice.wav");

test("a desktop recording sent again after its answer was lost is kept and charged once", async ({ page }) => {
  const me = await signedInLearner(page, testEmail("resend"));
  const token = await desktopKey(page);

  // Between the app and the site: passes everything on, but cuts the line before the first answer gets back.
  let answers = 0;
  const line = http.createServer((req, res) => {
    const on = http.request(`${SITE}${req.url}`, { method: req.method, headers: { ...req.headers, host: new URL(SITE).host } }, (answer) => {
      if (++answers === 1) {
        answer.resume();
        return void answer.on("end", () => req.socket.destroy());
      }
      res.writeHead(answer.statusCode!, answer.headers);
      answer.pipe(res);
    });
    req.pipe(on);
  });
  await new Promise<void>((ok) => line.listen(0, "127.0.0.1", ok));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "talk-resend-"));
  try {
    const settings = { isConfigured: () => true, get: (k: string) => (k === "token" ? token : `http://127.0.0.1:${(line.address() as AddressInfo).port}`) };
    const uploaded: string[] = [];
    const app = new Uploader({ dir, settings, log: () => {}, onUploaded: (s) => uploaded.push(s.id) });

    await app.enqueue({ mic: fs.readFileSync(VOICE), others: null, topic: "Weekly sync", source: "dictation" });
    expect(answers).toBe(1);
    expect(app.pendingCount(), "the app still has it, because it never heard back").toBe(1);
    const [first] = await recordingsOf(me.id);
    await expect.poll(async () => (await recordingsOf(me.id))[0].status, { timeout: 90_000 }).toBe("done");
    const used = await usedSeconds(me.id);
    expect(used).toBeGreaterThan(0);

    await app.flush();
    expect(app.pendingCount()).toBe(0);
    expect(uploaded).toEqual([first.id]);
    expect(await recordingsOf(me.id)).toHaveLength(1);
    expect(await usedSeconds(me.id)).toBe(used);
  } finally {
    line.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
