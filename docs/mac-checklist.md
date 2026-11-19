# Desktop app: Mac checklist

Everything below was tested on Linux with a virtual screen and virtual audio. These steps need a real Mac.

## 1. Get the app

Easiest, from source on your Mac:

```bash
git clone https://github.com/estifanos-neway/talk.git && cd talk && git checkout phase-1-web-practice
cd desktop && npm install && npm start
```

(Or enable the build workflow, see desktop/README.md, and download **Talk-mac** from GitHub Actions.)

## 2. Connect

1. The Settings window opens on first start. Paste the **server address** and **key** from the web app's
   **Desktop app** page.
   - If the web app runs on the VPS behind your SSH tunnel, the address is `http://localhost:3333` (keep the
     tunnel open).
2. Click **Test connection**: it should say "Connected."

## 3. Check each of these

| # | Check | Expected |
|---|---|---|
| 1 | Menu bar shows the Talk icon (three bars) | Clicking it shows "Waiting for a call" |
| 2 | Join a Google Meet call in Chrome and stay 10+ seconds | Icon gets a red dot; menu shows "Recording ... (0:12)". macOS asks for Microphone and Screen Recording permission the first time |
| 3 | Talk for a minute, have someone (or a YouTube video in the call) speak too | |
| 4 | Leave the call | About 15 s later: "Analysing your call" notification, then "Your feedback is ready" |
| 5 | Open the recording in the web app | The **Conversation** tab shows the other people's lines as grey bubbles |

If step 5 shows only your own lines, macOS didn't give the app system audio. Then:

1. Install [BlackHole 2ch](https://existential.audio/blackhole/).
2. In Audio MIDI Setup, create a **Multi-Output Device** with your speakers/headphones and BlackHole, and use it as
   the output.
3. In Talk's Settings, set **Call audio** to "BlackHole 2ch".

Tell Claude which checks failed, and what `~/Library/Application Support/talk-desktop/talk.log` says.
