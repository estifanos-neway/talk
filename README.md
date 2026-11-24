# talk

A speaking coach that learns from how you actually speak: your meetings, dictation and practice sessions.
It always shows your current level, goals, focus areas, lessons and practice, updated after every recording.

## What's here

| Part | What it does |
|---|---|
| **Web app** (`src/`) | Today page (level, skills, goals, next lesson), recordings with conversation feedback, lessons with read-aloud drills, practice, uploads |
| **Desktop app** (`desktop/`) | Menu-bar app that notices calls (Meet, Zoom, Teams, Slack huddles) and records your mic and the call audio as two tracks. See [desktop/README.md](desktop/README.md) |
| **Analysis engine** (`src/lib/`) | Pronunciation, delivery, grammar, word choice, and whether you answered what you were asked |

## Getting started

Requires Node.js 22.13+ and ffmpeg.

```bash
npm install
cp .env.example .env.local   # fill in the keys
npm run voice-model          # once: download the voice-recognition model (~26 MB)
npm run dev -- -H 127.0.0.1  # http://localhost:3000
```

Keys in `.env.local`:

- `OPENAI_API_KEY`, `OPENAI_MODEL` (with `LLM_PROVIDER=openai`), or `ANTHROPIC_API_KEY` for Claude.
- `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`: Azure Speech, for transcripts and pronunciation scores.
- `TALK_API_TOKEN`: the key the desktop app uses to upload recordings.

Data (database, voice model, temporary audio) lives in `~/.talk`; set `TALK_DATA_DIR` to change it.

## How a recording is analysed

```
mic track (you) ──────► Azure: transcript + pronunciation per sound ─┐
                 └────► Whisper: counts "um"/"uh" (Azure drops them)  ├─► AI coach ─► lessons, scores, feedback
call track (others) ──► Azure: transcript, for context ──────────────┘    on answers in context
```

- **Meetings** (desktop app): two separate tracks, so your voice is never confused with others'. Other people's
  voices that leak into your mic (no headphones) are detected and removed.
- **Uploads** (audio or video, one track): split by speaker. Your voice is recognised automatically once Talk has
  learned it from your practice sessions; otherwise you pick it on a "Which one is you?" screen.
- **Practice**: talk about a prompt in the browser.
- Audio is deleted after analysis, except short clips of your own voice around each moment (for replay in
  practice). Transcripts and scores are kept. Other people's voices are never kept.

## Testing

Everything can be tested without a human speaker: test meetings are generated with text-to-speech (several voices,
planted mistakes) and run through the whole system.

```bash
npm run fixtures                                                  # generate test audio (cached)
TALK_DATA_DIR=~/.talk-test ANALYSIS_CACHE=1 npx next dev -H 127.0.0.1 -p 3100   # test server
npm run test:e2e                                                  # meetings, leaky mic, uploads, voice recognition, drills
cd desktop && npm test && npm run test:e2e                        # desktop app (Linux: virtual screen + audio)
```

`ANALYSIS_CACHE=1` caches speech and AI results by audio hash, so repeat runs cost nothing.

## Known limitations

- Single user by default: one password (`TALK_PASSWORD`) protects the web app, and the desktop app uses its own key. Accounts (email sign-in, a data folder per user, per-user desktop keys) switch on with `scripts/migrate-multi-user.mjs`: see `docs/multi-user.md`.
- English only for now.
- Desktop app builds aren't code-signed, and Mac system-audio capture still needs testing on a real Mac
  (see [docs/mac-checklist.md](docs/mac-checklist.md)).
- Analysis runs inside the web server process; a job queue is needed before many users.
