// Talk's phone apps load the website in a native shell. By default that is the live site.
// Test builds point at another copy of the site: set TALK_APP_URL when running `npx cap sync`, e.g.
//   TALK_APP_URL=http://10.0.2.2:3100 npx cap sync android   (the Android emulator's name for the computer it runs on)
//   TALK_APP_URL=http://127.0.0.1:3100 npx cap sync ios      (the iPhone simulator shares the Mac's network)
const url = process.env.TALK_APP_URL || "https://talk.estifanos.dev";
const plainHttp = url.startsWith("http://");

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
