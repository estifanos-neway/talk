# Desktop app: Mac checklist

Everything below was tested on Linux with a virtual screen and virtual audio. These steps need a real Mac.

## 1. Get the app

Easiest, from source on your Mac:

```bash
git clone https://github.com/estifanos-neway/talk.git && cd talk && git checkout phase-1-web-practice
cd desktop && npm install
npm run build:mac-helper   # builds the small helper dictation uses (needs Xcode command line tools: xcode-select --install)
npm start
```

(Or enable the build workflow, see desktop/README.md, and download **Talk-mac** from GitHub Actions.)

## 2. Connect

1. The Talk window opens on first start, and Talk shows in the Dock. Click **Sign in with Talk**, confirm with
   **Connect** in the browser, and come back.
2. It should switch to "Talk, quietly." with a **Connected** card and three switches.

## 3. Check each of these

| # | Check | Expected |
|---|---|---|
| 1 | Menu bar shows the Talk icon (three bars) | Clicking it shows "Waiting for a call" |
| 2 | Join a Google Meet call in Chrome and stay 10+ seconds | Icon gets a red dot; menu shows "Recording ... (0:12)". macOS asks for Microphone and Screen Recording permission the first time |
| 3 | Talk for a minute, have someone (or a YouTube video in the call) speak too | |
| 4 | Leave the call | About 15 s later: "Analysing your call" notification, then "Your feedback is ready" |
| 5 | Open the recording in the web app | The **Conversation** tab shows the other people's lines as grey bubbles |
| 6 | Start a Slack huddle (or a Zoom, Teams or FaceTime call) and talk for a minute | Recorded as a call, not as dictation: the app goes by which call app has the mic open, since a huddle has no window of its own |

If step 5 shows only your own lines, macOS didn't give the app system audio. Then:

1. Install [BlackHole 2ch](https://existential.audio/blackhole/).
2. In Audio MIDI Setup, create a **Multi-Output Device** with your speakers/headphones and BlackHole, and use it as
   the output.
3. In Talk's Settings, set **Call audio** to "BlackHole 2ch".

## 4. Always-on dictation (new, 2026-11-25)

Needs macOS 14.2 or later, and the helper from step 1 (`desktop/native/bin/mic-users`).

| # | Check | Expected |
|---|---|---|
| 6 | Run `./native/bin/mic-users` in Terminal while nothing uses the mic | Prints nothing |
| 7 | Start dictation in Notes (Edit > Start Dictation) or a voice memo, run it again | Prints a line like `{"pid":…,"bundleId":"com.apple.Notes","name":"Notes"}`. Talk itself must not appear while it isn't recording |
| 8 | With Talk running, dictate into Notes for 30+ seconds | Within ~10 s the menu shows "Listening to your dictation in Notes" and the icon gets the red dot; the first time, a notification says Talk is learning from your dictation |
| 9 | Stop dictating | The red dot goes away within ~10 s, and macOS's orange mic dot goes away too (Talk only holds the mic while you dictate) |
| 10 | Menu > **Never listen in Notes** while it's listening | It stops; Notes appears under "Never listen in" in Settings |
| 11 | Menu > **Pause dictation for an hour** | The menu shows "Dictation paused until …"; dictating doesn't start it |
| 12 | Join a Meet call while dictation is on | Only the call is recorded (no "Listening to your dictation" during the call) |
| 13 | After 20 quiet minutes (or at the top of the hour) | A recording called "Dictation in Notes, 14:00" appears in the web app, with no notification |

If step 7 prints Talk's own name while Talk is listening, or nothing at all while Notes dictates, tell Claude: the
helper reads Core Audio's per-process input state (`kAudioProcessPropertyIsRunningInput`), which is new in 14.2.

Tell Claude which checks failed, and what `~/Library/Application Support/talk-desktop/talk.log` says.
