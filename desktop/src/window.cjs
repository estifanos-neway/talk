/**
 * Talk's window: the website's own screens (Today, lessons, recordings), with one line at the bottom that says what
 * the recorder is doing. Three layers:
 * - the window itself shows app.html: the recording line, and "No connection." when the site can't be reached;
 * - the site, in a view of its own above it, everywhere but the line. It has its own cookies (partition persist:talk)
 *   and no way to reach the app (no preload script);
 * - the recording settings (settings.html#sheet), a see-through view over the site while they're open.
 *
 * The site is signed in with this computer's key (POST /api/desktop/session), so nobody signs in twice.
 */
const { BrowserWindow, WebContentsView, screen, session, shell } = require("electron");
const path = require("node:path");
const { placeFor, isSignedOutPage, isSignOut } = require("./links.cjs");

const BAR = 56;
const PRELOAD = path.join(__dirname, "preload.cjs");

class TalkWindow {
  /** onSignedOut: the person signed out in the window, or this computer was disconnected. */
  constructor({ settings, log, onSignedOut }) {
    Object.assign(this, { settings, log, onSignedOut });
    this.server = settings.get("serverUrl").replace(/\/+$/, "");
    this.win = null;
    this.site = null;
    this.sheet = null;
    this.offline = false;
    this.leaving = false;
    this.returning = false;
    /** A page was asked for and hasn't arrived: what the page before it still reports doesn't count. */
    this.awaiting = false;
    this.signIns = [];
    this.page = "/";
    this.signIns = [];
    this.session = session.fromPartition("persist:talk");
    // The site may use the microphone (lessons, recording a talk) and copy text; nothing else, and only Talk's site.
    const own = (origin) => placeFor(origin, this.server) === "window";
    this.session.setPermissionRequestHandler((_wc, permission, cb, details) =>
      cb(own(details.requestingUrl) && ((permission === "media" && !details.mediaTypes?.includes("video")) || permission === "clipboard-sanitized-write")),
    );
    this.session.setPermissionCheckHandler((_wc, permission, origin, details) => own(origin) && ((permission === "media" && details.mediaType !== "video") || permission === "clipboard-sanitized-write"));
  }

  get isOpen() {
    return Boolean(this.win);
  }

  /** Shows the window. With a page ("/sessions/1") it goes there; without one it stays where the person was. */
  open(page) {
    if (this.win) {
      if (this.win.isMinimized()) this.win.restore();
      this.win.show();
      this.win.focus();
      if (page) this.load(page);
      return;
    }
    const area = screen.getPrimaryDisplay().workAreaSize;
    this.win = new BrowserWindow({
      width: Math.min(1240, area.width),
      height: Math.min(812, area.height),
      minWidth: 560,
      minHeight: 520,
      title: "Talk",
      backgroundColor: "#fbfaf6",
      webPreferences: { preload: PRELOAD, contextIsolation: true, sandbox: true },
    });
    this.win.setMenuBarVisibility(false);
    this.win.loadFile(path.join(__dirname, "app.html"));
    this.win.on("resize", () => this.layout());
    this.win.on("closed", () => {
      // Views aren't closed with their window; left open, the site would keep running (and hold the mic).
      for (const view of [this.site, this.sheet]) if (view && !view.webContents.isDestroyed()) view.webContents.close();
      this.win = this.site = this.sheet = null;
    });
    this.site = new WebContentsView({ webPreferences: { session: this.session, contextIsolation: true, sandbox: true } });
    this.site.setBackgroundColor("#fbfaf6");
    this.win.contentView.addChildView(this.site);
    this.watch(this.site.webContents);
    this.layout();
    this.load(page || "/");
  }

  layout() {
    if (!this.win) return;
    const [width, height] = this.win.getContentSize();
    const above = { x: 0, y: 0, width, height: Math.max(0, height - BAR) };
    this.site?.setBounds(above);
    this.sheet?.setBounds(above);
  }

  watch(wc) {
    const elsewhere = (url) => {
      if (placeFor(url, this.server) === "browser") shell.openExternal(url);
    };
    wc.setWindowOpenHandler(({ url }) => {
      if (placeFor(url, this.server) === "window") wc.loadURL(url);
      else elsewhere(url);
      return { action: "deny" };
    });
    const guard = (event) => {
      if (!event.isMainFrame || placeFor(event.url, this.server) === "window") return;
      event.preventDefault();
      elsewhere(event.url);
      // The page thinks it is leaving (the payment button waits for it): give it back as it was.
      setTimeout(() => !wc.isDestroyed() && wc.reload(), 300);
    };
    wc.on("will-navigate", guard);
    wc.on("will-redirect", guard);
    // A page that asks "leave?" (a talk being recorded) gets no question in a view, only a stuck window: let it go.
    wc.on("will-prevent-unload", (event) => event.preventDefault());
    wc.on("did-start-navigation", (event) => {
      if (event.isMainFrame && isSignOut(event.url)) this.leaving = true;
    });
    const arrived = (url) => {
      if (isSignedOutPage(url)) return this.signedOut();
      if (placeFor(url, this.server) === "window") this.page = new URL(url).pathname + new URL(url).search;
    };
    wc.on("did-navigate", (_e, url) => {
      this.awaiting = false;
      arrived(url);
    });
    wc.on("did-navigate-in-page", (_e, url, isMainFrame) => isMainFrame && !this.awaiting && arrived(url));
    wc.on("did-fail-load", (_e, code, why, _url, isMainFrame) => {
      if (!isMainFrame || code === -3) return; // -3: replaced by another page
      this.log(`window: the site didn't open (${why || code})`);
      this.setOffline(true);
    });
    wc.on("did-finish-load", () => this.log("window: showing Talk"));
  }

  setOffline(offline) {
    this.offline = offline;
    this.site?.setVisible(!offline);
    this.win?.webContents.send("app:offline", offline);
  }

  /** Opens a page of the site, signing the window in first if it has no session yet. */
  async load(page) {
    this.page = page;
    try {
      const cookies = await this.session.cookies.get({ url: this.server });
      if (!cookies.some((c) => c.name.endsWith("session_token")) && !(await this.signIn())) return;
    } catch (err) {
      this.log(`window: couldn't sign in (${err.message})`);
      return this.setOffline(true);
    }
    if (!this.site) return;
    this.setOffline(false);
    // Failures arrive in did-fail-load.
    this.awaiting = true;
    this.site.webContents.loadURL(this.server + page).catch(() => {});
  }

  retry() {
    return this.load(this.page);
  }

  /** Swaps this computer's key for a session in the window. False when the key no longer works. */
  async signIn() {
    const res = await this.session.fetch(`${this.server}/api/desktop/session`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.settings.get("token")}` },
      credentials: "include",
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 401) {
      this.log("window: this computer was disconnected");
      this.onSignedOut();
      return false;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    this.signIns.push(Date.now());
    this.log("window: signed in");
    return true;
  }

  /** The site showed its sign-in page: the person signed out, or the session ended (then sign in again by ourselves). */
  async signedOut() {
    if (this.leaving) {
      this.leaving = false;
      return this.onSignedOut();
    }
    // One arrival can be reported twice (the page, then a step within it).
    if (this.returning) return;
    this.site?.setVisible(false);
    // Signed in again and again, and still refused: don't go round in circles.
    this.signIns = this.signIns.filter((at) => Date.now() - at < 60_000);
    if (this.signIns.length >= 4) return this.setOffline(true);
    this.returning = true;
    try {
      if (await this.signIn()) await this.load(this.page);
    } catch (err) {
      this.log(`window: couldn't sign in again (${err.message})`);
      this.setOffline(true);
    } finally {
      this.returning = false;
    }
  }

  /** Ends the window's session and forgets everything of the account that was signed in here. */
  async clear() {
    this.close();
    this.page = "/";
    this.awaiting = this.leaving = false;
    await this.session.fetch(`${this.server}/api/logout`, { method: "POST", credentials: "include", signal: AbortSignal.timeout(3000) }).catch(() => {});
    this.signIns = [];
    await this.session.clearStorageData();
    await this.session.clearCache();
  }

  close() {
    this.win?.destroy();
  }

  openSheet() {
    if (!this.win || this.sheet) return this.sheet?.webContents.focus();
    this.sheet = new WebContentsView({ webPreferences: { preload: PRELOAD, contextIsolation: true, sandbox: true, transparent: true } });
    this.sheet.setBackgroundColor("#00000000");
    this.win.contentView.addChildView(this.sheet);
    this.layout();
    this.sheet.webContents.loadFile(path.join(__dirname, "settings.html"), { hash: "sheet" });
    this.sheet.webContents.focus();
  }

  closeSheet() {
    if (!this.sheet) return;
    this.win?.contentView.removeChildView(this.sheet);
    this.sheet.webContents.close();
    this.sheet = null;
    this.site?.webContents.focus();
  }

  /** To the recording line and, when open, the recording settings. */
  send(channel, value) {
    this.win?.webContents.send(channel, value);
    this.sheet?.webContents.send(channel, value);
  }
}

module.exports = { TalkWindow };
