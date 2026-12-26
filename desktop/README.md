# Talk desktop app

Practise in the window, record in the background. The window shows Talk itself (Today, your path, lessons, progress),
signed in, with one line at the bottom about recording. The app lives in the menu bar and the Dock (Mac) or the system
tray (Windows); closing the window leaves it running. Set it up once and it records your calls in the background: your microphone and the call audio as two separate tracks, so the coach always knows which voice is
yours and what you were asked. Recordings upload to Talk and appear on the Today page about a minute later.

## Consent

During set-up the app asks two questions, one at a time (`src/consent.cjs`, words copied from the site's
`src/lib/legal/consent.ts`): whether you will tell people on your calls that you are recording (an unticked box;
calls are never recorded until you tick it and turn call recording on), and whether to learn from dictation (off
unless you turn it on). Each call recording shows a notification reminding you to tell the others, and the menu's
"Stop and delete this recording" throws it away. Test machines can answer both up front with `TALK_CALL_CONSENT=1`
and `TALK_DICTATION=1`.

## Install (test builds)

Download the newest build from the [latest release](https://github.com/estifanos-neway/talk/releases/latest):
`Talk-mac-arm64.zip` (Apple silicon), `Talk-mac-x64.zip` (Intel Mac) or `Talk-windows-setup.exe`. Starting the
**Desktop app** workflow by hand on `main` publishes one (after the site it needs is live); every other run keeps its
builds in the run's Artifacts.

The builds aren't code-signed yet, so your computer warns about them:

- **Mac**: unzip, move `Talk.app` to Applications and open it once. macOS refuses; open **System Settings >
  Privacy & Security**, scroll down and choose **Open Anyway**. (Or run `xattr -cr /Applications/Talk.app` in
  Terminal once, then open it.)
- **Windows**: run the installer; on the SmartScreen warning choose **More info**, then **Run anyway**.

## Set up

1. Open Talk (the Talk window opens by itself the first time; later, click the Dock icon or choose **Open Talk** in
   the menu bar).
2. Choose **Sign in with Talk**. Your browser opens Talk; confirm with **Connect** and the app signs itself in. This
   is the only way in: there are no keys to paste and no server to pick (the app always uses talk.estifanos.dev;
   tests point it elsewhere with `TALK_SERVER_URL`). **Sign out** (in Talk's own menu or under **Recording settings**) forgets this computer's key;
   the Connect page's **Connected computers** disconnects it for good.
3. Allow **Microphone** and **Screen recording** when asked (Mac: System Settings, Privacy & Security). Screen
   recording is how the app gets call audio and sees when a call starts.
4. After the two questions Talk opens in the window, and you can start practising.

## The window

- `src/window.cjs` holds three views: Talk's site (its own stored session, no access to the app), the recording line
  (`app.html`) and the **Recording settings** sheet (`settings.html#sheet`). The set-up window is the same `settings.html`.
- The window signs itself in with the computer's key (`POST /api/desktop/session`, see `docs/accounts.md`), and again
  when its session ends. A key that no longer works brings back "Sign in with Talk".
- The line says what recording is doing: waiting for a call, recording (with **Stop** and delete), or what is missing
  (`src/line.cjs`).
- Only Talk's own pages open inside; every other link opens in the browser (`src/links.cjs`). Only Talk's own pages
  may use the microphone.
- With no connection it says so, with **Try again**. Calls are still recorded and sent later.
- When the computer starts the app at login, it starts without showing the window.

## How it works

- Every 5 seconds the app checks window titles for a call: Google Meet tabs, Zoom and Teams meeting windows,
  Slack huddles. When one stays open for 10 seconds, recording starts; 15 seconds after it closes, recording stops.
- **Record this call now** and **Record just my voice** in the menu cover calls that aren't detected.
- **Each call waits an hour** on the server before it is checked. Until then it is listed in the menu with
  **Remove this call** (also on the website and in the phone app), which deletes it for good: never checked, no minutes used.
- **Always-on dictation** (off until you say yes to its question during set-up; switch it in the menu or Recording settings): while another app is using your
  microphone (dictating into Slack or Notes, talking to an assistant), Talk listens too, and stops when that app
  does. It never listens during a call recording, while paused ("Pause dictation for an hour"), or in apps you've
  chosen to skip ("Never listen in …"). The snippets of each clock hour are gathered into one recording (uploaded
  when the hour ends, after 20 quiet minutes, or at 25 minutes of speech), with no notification. The coach counts
  dictation as weaker evidence than meetings. Talk opens the mic only while a snippet lasts, and the tray icon shows
  the red dot while it listens.
  - How it knows another app is using the mic: Linux asks PulseAudio/PipeWire; Mac uses a tiny helper
    (`native/mic-users.swift`, macOS 14.2+, built with `npm run build:mac-helper`); Windows reads the privacy
    settings' list of apps using the microphone. Without that, dictation stays off.
- Recordings shorter than a minute are ignored. Uploads are queued on disk and retried if you're offline.
- If the other people are missing from your recordings (system audio capture isn't available on every Mac),
  install [BlackHole](https://existential.audio/blackhole/), route your call audio through it, and choose it as
  **Call audio** under **Recording settings**, More.

## Develop

```bash
npm install
npm start           # run from source
npm test            # unit tests (call detection, dictation rules)
npm run test:e2e    # Linux only: full test with a virtual screen, virtual audio and a fake Meet window
npm run test:dictation  # Linux only: dictation with a virtual mic and a stand-in app using it
npm run dist        # build an installer for the current platform
```

`npm run build:mac-helper` makes one helper for both Apple silicon and Intel. With only the command line tools
(no Xcode) it can fail with `redefinition of module 'SwiftBridging'`; installing Xcode and pointing
`xcode-select` at it fixes that.
