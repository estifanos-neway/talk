# Handoff: where Talk is and what's next

Written 2026-11-23 for the next Claude session picking up this project. Read this, then `CLAUDE.md`.

## Start here

- **Branch:** `phase-1-web-practice`. All work is here and pushed; it has never been merged to `main` and there is no
  PR. Push with `git -c credential.helper='!gh auth git-credential' push`.
- **Live:** https://talk.estifanos.dev runs this branch (deploy: `npx next build && sudo systemctl restart talk`).
  Real data is in `~/.talk`; test data is in `~/.talk-test`.
- **Roadmap (keep it updated after every decision or landing):** Claude Doc
  https://claude.ai/artifact/XXEaewyuh8AvPU2duYJd8m, via the Claude Docs tools.
- **Next task:** build the chapter screen (step player) into the app, from the approved mockup. Details below.

## How the owner works

- Short replies: one-line outcome, then a few bullets. Details only on request.
- Low reading, expressive UI: "click, see, hear". The owner rejects text-heavy screens immediately.
- Designs go through clickable HTML mockups in `public/mockups/...` first, iterated on screenshots, then get built.
- Don't take the owner's examples literally. When they say "sales, developer, leader" or "Wispr Flow", those are
  examples of a general idea. Ask yourself what the general version is.
- Talk is a product for the market, not a personal tool.
- Every paid API call must be logged for cost tracking (see "Cost" below).
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; never put model names in code.

## What exists

### The app (Next.js 16, SQLite, OpenAI + Azure Speech)

- **Pages:**
  - Today (`/`), Recordings, meeting review, moment practice, Learning, Practice and Connect.
  - The **path** (`/path`).
  - `/lab`, a behind-the-scenes page that isn't in the menu: skills, top issues, path, goals, focus and spending.
- **Design: "Modern Gallery".**
  - Colours: warm white `#FBFAF6`, charcoal, olive only for current/selected.
  - Type and art: Newsreader serif plus Figtree, painted sky-and-fields artwork.
  - Layout: every page fits one screen except lists; desktop gets its own layouts.
- **Header:**
  - On Today it shows just the logo.
  - Elsewhere it shows `‹ Page name`. The chevron goes back to the previous page in this tab, or one level up
    (`src/components/nav.tsx`).
- **Desktop app** (`desktop/`, Electron): records the mic and the call audio as two tracks and uploads them. It has
  not been tested on a real Mac yet (`docs/mac-checklist.md`).

### The curriculum engine (`src/lib/curriculum/`, tests in `test/unit`, run `npm test`)

- `skills.ts`:
  - About 40 skills on 5 axes: pronunciation, fluency, grammar, vocabulary, structure.
  - Each skill has an impact weight, thresholds, prerequisites (`after`), and a short `action` used as its chapter
    title (at most 6 words).
- `evidence.ts`: every recording becomes per-skill observations (errors per opportunity, or a score). They are rebuilt
  from stored reports whenever `EXTRACTOR_VERSION` changes.
- `model.ts`:
  - Decaying estimates with confidence ranges.
  - An issue needs 3+ recordings on 2+ days and enough evidence; flagging has hysteresis so issues don't flip.
  - Focus areas weight ×2; free-form goals weight their skills ×1.25–2; "just my accent" lowers a skill.
- `planner.ts` (pure):
  - Chapters of short steps. The path refreshes after 3 new recordings, a finished chapter, or a change of
    goals/focus, and the current chapter never changes under the user.
  - Prerequisites come first. Finished skills rest 14 days, get spaced reviews at 3, 7 and 21 days, and count as
    mastered after 3 clean real recordings over 2+ weeks.
  - `chapterLine()` gives each chapter a short line (at most 38 characters) from the user's own speech.
- `content.ts`: builds a chapter's exercise material from the user's own sentences and clips. The AI only fills small
  typed pieces, and validators drop anything wrong. Content is generated once per chapter and stored
  (`chapter_content` table).
- `minimal-pairs.ts`: hand-picked word pairs (ship/sheep and so on), verified against CMUdict in tests. They are
  never written by the AI.
- `goals.ts`: a goal in the user's own words becomes skill weights plus practice situations.
- `service.ts`:
  - `getCurriculum()` gives the model, plan (replanning when due), progress and preferences.
  - `getPathView()` gives the path page's data.
  - `chapterContent()` gives the exercises.
  - Goals: `addGoal` / `removeGoal`.
- **Storage** (`src/lib/db.ts`): tables `observations`, `plans`, `step_progress`, `chapter_content` and
  `usage_events`. Preferences are in `app_state`.
- The research behind all this: `reports/Adaptive speaking curriculum design.md`.

### Cost

- `src/lib/usage.ts`: wrap work in `withUsage({ activity, sessionId }, fn)`, and call
  `recordUsage(service, units, purpose)` inside every paid call. Prices are estimates in `src/lib/pricing.ts`.
  `/lab` shows spending.
- Long silences are cut before audio goes to paid speech services (`src/lib/audio/silence.ts`, with times mapped
  back), and the call audio goes to OpenAI transcription. An hour-long meeting is estimated at about $1.

## Next: build the chapter screen

- **Approved direction (mockup):** `public/mockups/chapter/index.html`, live at `/mockups/chapter`. It shows six steps
  for "Answer first, then explain".
- **The frame:**
  - Header `‹ chapter title`, then a thin six-part progress bar.
  - Each step has a big italic title, one short hint, and the interaction as the main thing on screen.
  - A small round → arrow activates once the step is done. There is no big Continue bar; the owner dislikes them.
  - On desktop, the step sits on the left and the painting on the right.
- **The steps** (step kinds are in `planner.ts` `LADDERS`; content shapes in `content.ts`):
  1. hear: question bubble plus the user's clip.
  2. spot: three choices.
  3. fix / order: tap the pieces of the stronger answer in order.
  4. say: mic, live waveform, cues that light up.
  5. transfer: a new question.
  6. checkpoint: no cues.
  7. done: the token lights up, the result, and the next chapter.
- **Route:** suggested `/path/[chapterId]`. The path page currently links chapters to the nearest existing practice
  (`practiceHref` in `service.ts`); switch that to the new route.
- **Reuse:**
  - Recording: `src/components/recorder.tsx` and `use-recorder`.
  - Read-aloud scoring: `/api/drills` (Azure scripted).
  - Clips: `AudioClip`.
  - Example voices: `/api/speech`.
- **Still needed:**
  - Save step results with `saveStepProgress`. The checkpoint sets `checkpointPassed`, which finishes the chapter
    and triggers a replan.
  - Score "say" and "transfer" steps. Use Azure for read-aloud, and for free speech, transcription plus a narrow AI
    rubric check (log its cost).
- **Other chapter types** (grammar, sounds, fluency, vocabulary) use the same frame with their own middle part:
  - sounds: minimal-pair listening;
  - fluency: retell in 60, 45, then 30 seconds;
  - grammar and vocabulary: spot the slip, choose the fix, say it.
  Mock one before building it if it isn't obvious.

## After that (from the roadmap)

1. Goals, focus and top issues as real screens. They only exist on `/lab` now.
2. Always-on dictation in the desktop app: record whenever any app uses the mic, with an off switch, per-app opt-out
   and pause. It counts as weaker evidence than meetings.
3. Getting ready for other users: real accounts, the phone app (Capacitor), Mac testing and signed installers.
4. Later: timeline plans ("better grammar in a month"), and a 3–4 minute placement session so new users get a path
   on day one.

## Testing

- `npm test` runs the unit tests.
- `bash scripts/test-server.sh` starts an isolated production build on `:3100` with test data and no sign-in.
  - Add `LIKE_LIVE=1` to use a copy of real data with sign-in.
  - New files in `public/` need a server restart before they're served.
- `node scripts/e2e.mjs` checks the analysis end to end on the test server.
- `npx vitest run -c scripts/dev/vitest.config.mts` checks AI exercise and goal quality on real models. It costs a
  few cents.
- Screenshots: Playwright, with phone 390×844 and desktop 1440×900.

## Open items for the owner

- Roll the Cloudflare token that was pasted in chat (it's saved at `~/.config/cloudflare/token`).
- `gh auth refresh -h github.com -s workflow` to turn on the desktop installer workflow (parked at
  `desktop/ci/desktop.yml`).
- Their real data has only 3 short practice recordings, so their path has one chapter. A real meeting will fill it.
