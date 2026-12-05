// Talk's phone apps load the website in a native shell. By default that is the live site.
// Test builds point at another copy of the site: set TALK_APP_URL when running `npx cap sync`, e.g.
//   TALK_APP_URL=http://localhost:3100 npx cap sync android  (with `adb reverse tcp:3100 tcp:3100`; localhost is a secure
//                                                             context, so the microphone works over plain http)
//   TALK_APP_URL=http://127.0.0.1:3100 npx cap sync ios      (the iPhone simulator shares the Mac's network)
// eslint-disable-next-line @typescript-eslint/no-require-imports -- CommonJS: the Capacitor CLI loads this file with require
const fs = require("node:fs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require("node:path");

const url = process.env.TALK_APP_URL || "https://talk.estifanos.dev";
const plainHttp = url.startsWith("http://");

// The "No connection." page (www/offline.html) is a file inside the app; its Try again goes back to this same site,
// so a test build retries the test site, not the live one. Written on every `npx cap sync`, before www is copied.
fs.writeFileSync(path.join(__dirname, "www", "site.js"), `window.TALK_SITE = ${JSON.stringify(url.replace(/\/$/, "") + "/")};\n`);

/** @type {import('@capacitor/cli').CapacitorConfig} */
module.exports = {
  appId: "app.talk.mobile",
  appName: "Talk",
  webDir: "www",
  backgroundColor: "#FBFAF6",
  server: {
    url,
    // Only test builds, which talk to a site on the same machine, may use plain http.
    cleartext: plainHttp,
    errorPath: "offline.html",
  },
  android: {
    allowMixedContent: false,
  },
  ios: {
    contentInset: "never",
    limitsNavigationsToAppBoundDomains: false,
  },
};
