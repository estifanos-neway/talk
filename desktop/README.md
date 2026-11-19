# Talk desktop app

Lives in the menu bar (Mac) or system tray (Windows). Set it up once and it records your calls in the
background: your microphone and the call audio as two separate tracks, so the coach always knows which voice is
yours and what you were asked. Recordings upload to your Talk server and appear on the Today page about a minute later.

## Install (test builds)

> **One-time setup**: the build workflow is parked at `desktop/ci/desktop.yml` because the server's GitHub login
> can't add workflows. To enable it, run `gh auth refresh -h github.com -s workflow` on the server, then move the file
> to `.github/workflows/desktop.yml` and push.

Builds come from GitHub Actions: open the repository's **Actions** tab, choose the latest **Desktop app** run, and
download **Talk-mac** or **Talk-windows** from its Artifacts.

The builds aren't code-signed yet, so your computer warns about them:

- **Mac**: unzip, move `Talk.app` to Applications, then run `xattr -cr /Applications/Talk.app` in Terminal once
  and open it. (Pick the `arm64` zip for Apple silicon, `x64` for Intel.)
- **Windows**: run the installer; on the SmartScreen warning choose **More info**, then **Run anyway**.

## Set up

1. Open Talk from the menu bar and choose **Settings…** (it opens by itself the first time).
2. Paste the **server address** and **key** from the web app's **Desktop app** page, then **Save**.
3. Allow **Microphone** and **Screen recording** when asked (Mac: System Settings, Privacy & Security). Screen
   recording is how the app gets call audio and sees when a call starts.

## How it works

- Every 5 seconds the app checks window titles for a call: Google Meet tabs, Zoom and Teams meeting windows,
  Slack huddles. When one stays open for 10 seconds, recording starts; 15 seconds after it closes, recording stops.
- **Record this call now** and **Record just my voice** in the menu cover calls that aren't detected, and dictation.
- Recordings shorter than a minute are ignored. Uploads are queued on disk and retried if you're offline.
- If the other people are missing from your recordings (system audio capture isn't available on every Mac),
  install [BlackHole](https://existential.audio/blackhole/), route your call audio through it, and choose it as
  **Call audio** in Settings.

## Develop

```bash
npm install
npm start           # run from source
npm test            # unit tests (call detection)
npm run test:e2e    # Linux only: full test with a virtual screen, virtual audio and a fake Meet window
npm run dist        # build an installer for the current platform
```
