const fs = require("node:fs");
const path = require("node:path");

/**
 * Uploads finished recordings to the Talk server. Recordings are written to a queue folder first,
 * so nothing is lost if the computer is offline or the server is down; the queue is retried regularly.
 * Files are deleted once the server has accepted them.
 */
class Uploader {
  constructor({ dir, settings, log = console.log, onUploaded = () => {}, onNoMinutes = () => {}, onPaused = () => {} }) {
    this.dir = path.join(dir, "pending");
    this.settings = settings;
    this.log = log;
    this.onUploaded = onUploaded;
    this.onNoMinutes = onNoMinutes;
    this.onPaused = onPaused;
    this.busy = false;
    fs.mkdirSync(this.dir, { recursive: true });
  }

  /** Saves a recording to the queue and tries to upload it straight away. */
  async enqueue({ mic, others, topic, source, startedAt, quiet = false }) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const folder = path.join(this.dir, id);
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder, "mic.webm"), Buffer.from(mic));
    if (others) fs.writeFileSync(path.join(folder, "others.webm"), Buffer.from(others));
    fs.writeFileSync(path.join(folder, "meta.json"), JSON.stringify({ topic, source, startedAt, quiet }));
    this.log(`queued recording ${id}`);
    return this.flush();
  }

  pendingCount() {
    return fs.readdirSync(this.dir).length;
  }

  /** Uploads everything in the queue, oldest first. */
  async flush() {
    if (this.busy || !this.settings.isConfigured()) return;
    this.busy = true;
    try {
      for (const id of fs.readdirSync(this.dir).sort()) {
        const ok = await this.uploadOne(path.join(this.dir, id));
        if (!ok) break; // server unreachable: try again later
      }
    } finally {
      this.busy = false;
    }
  }

  async uploadOne(folder) {
    const meta = JSON.parse(fs.readFileSync(path.join(folder, "meta.json"), "utf8"));
    const body = new FormData();
    body.append("audio", new Blob([fs.readFileSync(path.join(folder, "mic.webm"))], { type: "audio/webm" }), "mic.webm");
    const othersFile = path.join(folder, "others.webm");
    if (fs.existsSync(othersFile)) body.append("others", new Blob([fs.readFileSync(othersFile)], { type: "audio/webm" }), "others.webm");
    body.append("source", meta.source || "meeting");
    if (meta.topic) body.append("topic", meta.topic);

    const base = this.settings.get("serverUrl").replace(/\/+$/, "");
    try {
      const res = await fetch(`${base}/api/sessions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.settings.get("token")}` },
        body,
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) {
        this.log("upload rejected: the key is wrong. Update it in Settings.");
        return false;
      }
      if (!res.ok) {
        // Too many for now (this hour or today): the recording is fine, so it waits here and goes later.
        if (res.status === 429) {
          this.log(`upload refused for now (429), will retry: ${json.error}`);
          return false;
        }
        // The server understood but refused this recording (e.g. too short): don't retry it forever.
        if (res.status >= 400 && res.status < 500) {
          this.log(`upload refused (${res.status}): ${json.error}`);
          if (res.status === 402) this.onNoMinutes(json.error);
          fs.rmSync(folder, { recursive: true, force: true });
          return true;
        }
        // Free recordings are paused for everyone this month: this one waits here until they're open again.
        if (res.status === 503 && json.limit?.code === "busy") this.onPaused();
        this.log(`upload failed (${res.status}), will retry`);
        return false;
      }
      fs.rmSync(folder, { recursive: true, force: true });
      this.log(`uploaded, session ${json.id}`);
      this.onUploaded({ id: json.id, url: `${base}/sessions/${json.id}`, topic: meta.topic, quiet: Boolean(meta.quiet), startsAt: json.startsAt ?? null });
      return true;
    } catch (err) {
      this.log(`server unreachable (${err.message}), will retry`);
      return false;
    }
  }
}

module.exports = { Uploader };
