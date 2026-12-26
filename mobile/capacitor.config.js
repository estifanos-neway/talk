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
// Addresses Talk had before: the app fetches the sign-in it had there once (src/proxy.ts), inside its own web view.
const formerSites = ["talk.estifanos.dev"]; // former address
const plainHttp = url.startsWith("http://");

// The "No connection." page (www/offline.html, made here from offline.template.html on every `npx cap sync`) is a
// file inside the app. Its Try again goes back to this same site, so a test build retries the test site, not the live
// one. The address is written into the page itself: offline, the page can't load anything else (on Android a test
// site on localhost shares the app's own address, so even the app's other files are fetched from the network).
fs.writeFileSync(
  path.join(__dirname, "www", "offline.html"),
  fs.readFileSync(path.join(__dirname, "offline.template.html"), "utf8").replace("__TALK_SITE__", url.replace(/\/$/, "") + "/"),
);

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
    allowNavigation: process.env.TALK_APP_URL ? [] : formerSites.filter((h) => h !== new URL(url).host),
  },
  android: {
    allowMixedContent: false,
  },
  ios: {
    contentInset: "never",
    limitsNavigationsToAppBoundDomains: false,
  },
};
