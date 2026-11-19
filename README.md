# talk

A speaking coach that improves how you speak, using how you actually speak: practice sessions now, and later your meetings and voice dictation.

Record yourself talking and Talk scores six skills (pronunciation, fluency, intonation and rhythm, grammar, vocabulary, clarity), shows exactly where you slipped, gives lessons built from your own sentences, and tracks your progress over time.

## Status: Phase 1 (web practice tool)

| Phase | What | Status |
|---|---|---|
| 1 | Web practice tool + analysis engine | ✅ this repo |
| 2 | Chrome extension for Google Meet (records your own mic only) | planned |
| 3 | Desktop app for any app: Zoom, Teams, dictation | planned |
| 4 | Adaptive learning: spaced repetition, drills, weekly reports | planned |

## Getting started

Requires Node.js 22.13 or later.

```bash
npm install
cp .env.example .env.local   # then fill in the keys below
npm run dev                  # http://localhost:3000
```

You need two keys:

1. **Anthropic API key** from [console.anthropic.com](https://console.anthropic.com) → `ANTHROPIC_API_KEY`
2. **Azure Speech key + region**: in the Azure portal create a *Speech* resource, then copy a key and its region from *Keys and Endpoint* → `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`. The free tier (F0) includes several hours of audio a month.

To use OpenAI instead of Claude, set `LLM_PROVIDER=openai`, `OPENAI_API_KEY` and `OPENAI_MODEL`.

## How it works

```
Browser                                   Server
───────                                   ──────
Record mic (MediaRecorder)
Convert to 16 kHz mono WAV  ──POST /api/sessions──▶  create session, respond 202
Poll GET /api/sessions/:id                           in the background:
                                                     1. Azure Speech: transcript, word timings,
                                                        pronunciation scores for each sound
                                                     2. Delivery metrics: pace, fillers, pauses,
                                                        word variety
                                                     3. AI coach (Claude): grammar, vocabulary,
                                                        clarity, CEFR level, lessons
                                                     4. Combine into 6 skill scores → SQLite
Results page + progress page  ◀───────────────────
```

The upload endpoint is the same one the Chrome extension and desktop app will use (`source: "meeting" | "dictation"`).

**Privacy:** audio is held in memory only while it's analysed and is never written to disk. Only the transcript and scores are stored.

## Code map

| Path | What |
|---|---|
| `src/app/page.tsx`, `src/components/practice.tsx`, `recorder.tsx` | Practice page: prompts, recording, upload |
| `src/lib/audio/to-wav.ts` | Browser-side conversion to 16 kHz WAV |
| `src/app/api/sessions/` | Upload and status endpoints |
| `src/lib/analysis/pipeline.ts` | Runs the full analysis for one recording |
| `src/lib/speech/azure.ts` | Azure pronunciation assessment (unscripted, phoneme level, prosody) |
| `src/lib/analysis/metrics.ts` | Pace, fillers, pauses, word variety, fluency score |
| `src/lib/analysis/coach.ts`, `coach-schema.ts` | AI coaching prompt and the structured output schema |
| `src/lib/llm/` | Provider layer: `anthropic.ts` (default), `openai.ts` |
| `src/lib/profile.ts` | Skill profile and trends across sessions |
| `src/lib/db.ts` | Storage (SQLite now, the only file to change for Postgres) |
| `src/app/sessions/[id]/page.tsx`, `src/app/progress/page.tsx` | Results and progress pages |

## Known limitations

- Single user, no accounts yet. Add auth before deploying anywhere public.
- English (`en-US`) only for now. Azure supports other locales through `SPEECH_LANGUAGE`, but the prompts assume English.
- Recordings are capped at 15 minutes per upload. Long meetings will need chunked uploads (Phase 2).
- Analysis runs in the web server process. That's fine for a single server, but needs a job queue for scale.
