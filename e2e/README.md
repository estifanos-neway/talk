# End-to-end journeys

Tests that use Talk the way a person does: a real browser goes through the real production build, with the worker and
a fresh database behind it. They run on every pull request (the `e2e` job in `.github/workflows/ci.yml`) and block the
merge when a journey fails. The plan they come from: https://claude.ai/artifact/UkTSDVHqFeLiG1cALVCgJ5 (Linear TAL-56).

## Run them

```bash
# PostgreSQL on 127.0.0.1:5432 (user talk, password talk). The stack makes its own database talk_e2e on every start.
node scripts/e2e-stack.mjs up          # build, fresh database, start site + worker + stand-ins, wait until healthy
npx playwright test -c e2e             # all journeys, phone and desktop size
npx playwright test -c e2e --project phone guest   # one journey, one size
npx playwright show-report e2e/report  # what failed, with screenshots and a replay
node scripts/e2e-stack.mjs down
```

`E2E_SKIP_BUILD=1` reuses the last build. `E2E_ADMIN=1` also builds and starts the admin dashboard on :3300 (run
`npm ci` in `admin/` once); the admin journeys need it, as CI does.

Projects: `phone` and `desktop` run every `*.spec.ts`. `solo` runs the `*.solo.ts` journeys one at a time after them,
because they disturb the whole stack (stopping the worker, moving the clock, failing everyone's email). `desktop-app`
(only with `E2E_DESKTOP_APP=1`) starts the real Electron app on a virtual screen and sound card (one journey records a call, `desktop-window` opens Talk's screens inside the app): Linux with Xvfb,
openbox, PulseAudio and xmessage, and `npm ci` in `desktop/`. Its workflow is `.github/workflows/desktop-e2e.yml`. Logs are in `.e2e/web.log`, `.e2e/worker.log`, `.e2e/standins.log`.

## The stack

| | Address | Notes |
| --- | --- | --- |
| Site (`next start`) | `http://127.0.0.1:3200` (`E2E_PORT`) | Production build, `NODE_ENV=production`, listens on all interfaces |
| Worker | | `dist/worker.mjs`, takes analysis jobs as on the server |
| Stand-in server | `http://127.0.0.1:3901` (`E2E_STANDIN_PORT`) | `e2e/standins/server.mjs` |
| Database | `E2E_DATABASE_URL` | Dropped and made again on each `up`; its name must contain `e2e` or `test` |

Plain Node, no Docker: it runs on GitHub's Ubuntu and Mac machines. On a Mac, install PostgreSQL first
(`brew install postgresql@16 && brew services start postgresql@16`, then create the role `talk`) and ffmpeg.

For the Android emulator, start it with `E2E_HOST=localhost` and forward the two ports into the emulator
(`adb reverse tcp:3200 tcp:3200`, same for 3901), so email links, the stand-in Google page and cookies use the address the
emulator sees. Use localhost rather than 10.0.2.2: plain http there isn't a secure context, and the microphone would be
hidden. The iPhone simulator uses the default 127.0.0.1.

## Stand-ins

Every outside service is replaced, so a run costs nothing and gives the same answers every time. They switch on with
`TALK_STANDINS=1` (the stack sets it) and refuse to start unless the site's address is this machine or a private network,
so they can never run on the live site or staging (`src/lib/standins/guard.ts`).

| Service | Stand-in | Where |
| --- | --- | --- |
| AI coach | Answers at once with text that fits the schema ("Stand-in text: ...") | `src/lib/llm/fake.ts` |
| Speech scoring (Azure) | Hears where there is sound and answers for that much speech; silence gives no words | `src/lib/speech/standin.ts` |
| Email (Resend) | Caught by the stand-in server; tests read it and follow its link | `src/lib/accounts/email.ts` |
| Google sign-in | The stand-in server's own account chooser (Continue, Cancel), and its token exchange | `src/lib/standins/google.ts` |
| Clock | The site and the worker run ahead by an offset the test sets | `src/lib/standins/clock.ts` |
| Splitting speakers, spoken examples (OpenAI) | One speaker for uploads; hums as long as the sentence for `/api/speech` | `src/lib/speech/diarize.ts`, `standin.ts` |
| Provider failures | One learner's AI or speech fails like the real provider (quota, down, slow) | `src/lib/standins/faults.ts` |
| Payments, bot check | Off (no keys) | |

Talk's own code does everything else: accounts, guests moving into accounts, limits, the job queue, storage (on disk).

## Hooks for tests (also used by the phone and desktop app tests)

From `e2e/lib/standins.ts`, or over HTTP to the stand-in server:

| What | Helper | HTTP |
| --- | --- | --- |
| The newest email to an address, with its link | `latestEmail(to)` | `GET /_test/emails/latest?to=<address>&wait=20000` |
| Every email to an address | `allEmails(to)` | `GET /_test/emails?to=<address>` |
| Which account the next Google Continue signs in as | `nextGoogleAccount(email, name)` | `POST /_test/google {email, name}` |
| Move the clock | `moveClock({advanceMs})` | `POST /_test/clock {advanceMs}` or `{offsetMs}` |
| Make emails fail for a while | `failEmails(times, status)` | `POST /_test/fail {service: "resend", times, status}` |
| Put a learner at a limit | `setMinutesLeft({email}, leftSec)` | `POST <site>/api/standins/minutes {email or userId, leftSec}` (404 unless stand-ins are on) |
| Run the daily reminders now, at the test clock's time | `runRemindersNow()` | `POST <site>/api/standins/reminders` (404 unless stand-ins are on) |
| Send the "Talk is open again" emails now | `runReopenNow()` | `POST <site>/api/standins/reopen` (404 unless stand-ins are on) |
| Make one learner's AI or speech fail | `setFault(userId, {llm, speech})` | `POST /_test/faults` |
| Restart the worker hard | `restartWorker(waitMs)` | `node scripts/e2e-stack.mjs restart-worker` |
| Read the database | `db()` | `E2E_DATABASE_URL` |

The stand-in Google page has an Email field (filled with `nextGoogleAccount`'s address, or a fresh `@talk.test` one),
**Continue** and **Cancel**. Cancel comes back to Talk as Google's "access denied".

## The first week

`first-week.solo.ts` plays seven days for three people at once (a visitor from a post, a free account, someone who only
uses the desktop app), hour by hour, and checks every email's day and hour in their own time zone. Change it when the rules
for reminders, minutes or guests change. PostgreSQL's own `now()` doesn't move with the test clock, so anything a learner's
day or month depends on must be written with the app's time.

## Writing a journey

- One file per journey in `journeys/`, named for what the person does. Find things by what is on screen (roles, labels,
  words), not by test ids, so a journey breaks when a person would be stuck.
- Use fresh learners at `*.test` addresses (`testEmail()`): they are marked as test accounts.
- `onScreen(page, text)` skips Next's hidden route announcer, which repeats each page's heading.
- Chapters need about 3 minutes of speech before they appear: upload `longVoiceWav(200)`. `walkChapter(page)`
  (`lib/chapter.ts`) goes through the chapter player like a learner.
- Never skip or switch off a journey to get green. A journey that passes only on its retry is listed as flaky.

## Test voice

`fixtures/voice.wav` is a made-up voice-like sound (a hum with syllable rhythm), played into Chromium's fake
microphone. The stand-in speech only listens for where there is sound, so it needs no words. The nightly run with the
real services uses a real recorded voice instead (step 5 of the plan).
