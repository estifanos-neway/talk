/**
 * Call recordings the server holds for an hour before checking them, so the person can remove one they don't want
 * included (Talk server: meetingHoldSec). The app remembers the ones it uploaded, lists them in the menu with
 * "Remove this call", and forgets each once checking has started or it was removed.
 */
class HeldCalls {
  /** `settings` keeps the list across restarts (key heldCalls); `fetch` is injectable for tests. */
  constructor({ settings, fetch = globalThis.fetch, now = () => Date.now() }) {
    this.settings = settings;
    this.fetch = fetch;
    this.now = now;
    /** Ids removed from the menu in this run, so the watcher of an upload stops waiting for it. */
    this.removed = new Set();
  }

  /** The calls still in their hour, soonest first: [{ id, topic, startsAt (ms), url }]. */
  list() {
    const all = this.settings.get("heldCalls") || [];
    const live = all.filter((c) => c.startsAt > this.now());
    if (live.length !== all.length) this.settings.update({ heldCalls: live });
    return [...live].sort((a, b) => a.startsAt - b.startsAt);
  }

  add({ id, topic, startsAt, url }) {
    const at = Date.parse(startsAt);
    if (!id || !Number.isFinite(at) || at <= this.now()) return;
    this.settings.update({ heldCalls: [...this.list().filter((c) => c.id !== id), { id, topic: topic || null, startsAt: at, url }] });
  }

  forget(id) {
    this.settings.update({ heldCalls: this.list().filter((c) => c.id !== id) });
  }

  /** Deletes it on the server (audio and recording; never checked, no minutes used). Resolves to true when gone. */
  async remove(id) {
    const base = this.settings.get("serverUrl").replace(/\/+$/, "");
    const res = await this.fetch(`${base}/api/sessions/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${this.settings.get("token")}` } });
    if (!res.ok && res.status !== 404) throw new Error(`The server answered ${res.status}.`);
    this.removed.add(id);
    this.forget(id);
    return true;
  }
}

HeldCalls.prototype.wasRemoved = function (id) {
  return this.removed.has(id);
};

/** "less than a minute", "1 min", "42 min". */
function minutesLeft(ms) {
  return ms < 60_000 ? "less than a minute" : `${Math.ceil(ms / 60_000)} min`;
}

module.exports = { HeldCalls, minutesLeft };
