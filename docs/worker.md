# Background worker

Recordings are analysed by a separate worker, not inside the website, so many people recording at once never slow the
site and no recording gets stuck.

## How a recording flows

1. The site decodes the upload (so a bad file is refused at once), creates the recording, puts its audio in the store
   under `users/<userId>/queue/<sessionId>/` and, in one transaction, records the job in `analysis_jobs` and queues it
   in pg-boss (`src/lib/jobs/enqueue.ts`).
2. The worker (`src/worker/index.ts`, container `worker`) takes jobs in order. Each try runs in a child process with a
   time limit (`src/lib/jobs/worker.ts`), so a try that hangs is really stopped.
3. When a job ends, its queued audio is deleted. The recording is done, waiting for a voice choice, or failed with a
   reason a learner can read.

The waiting screen polls `GET /api/sessions/:id`, which returns the stage, the voice shape and an honest wait: place in
line, when it starts and when it should be done (`src/lib/jobs/estimate.ts`, learned from recent jobs).

## The same upload sent twice

The desktop app keeps a recording until the site answers, so a lost answer (connection drops, app quits) makes it send
the same files again. `POST /api/sessions` knows them by a hash (`sessions.upload_key`, unique per person) and gives the
first recording's answer: one recording, one charge (TAL-82). The key is saved in the transaction that queues the job,
so a try that failed before queueing never blocks the next one. Only desktop-app uploads count; the browser and
scripts that send `start=now` may repeat a clip.

## Call recordings wait an hour

A call recording from the desktop app (`POST /api/sessions` with `source=meeting`) is held for an hour before it is
checked (`meetingHoldSec` in `src/lib/jobs/config.ts`, `CALL_HOLD_HOURS` in `src/lib/legal/retention.ts`), so its
owner can remove one they don't want included (Estifanos, 2026-12-07). Practice and dictation are never held.

- The pg-boss job is sent with `startAfter`, and its `analysis_jobs.queued_at` is the time the hold ends, so a held
  job is not in line (the estimate and the admin dashboard's "waiting" skip it) and wait times stay honest.
- `GET /api/sessions/:id` reports `wait.state = "held"` with `startsInSec`; the recording page, the recordings list
  and Today say "Starts in 42 min" and offer Remove. The desktop app's menu lists its waiting calls with Remove.
- Remove is the usual `DELETE /api/sessions/:id`: `removeSessionJobs` takes jobs that haven't started off the queue,
  forgets them and deletes the queued audio. Nothing is checked and no minutes are charged.
- `TALK_MEETING_HOLD_SEC` changes the hold (the e2e stack uses 0); an upload with `start=now` skips it (the live
  check, the load test and `scripts/e2e.mjs` use that).

## Queues

| Queue      | What                                           | At a time                         |
| ---------- | ---------------------------------------------- | --------------------------------- |
| `analysis` | recordings, uploads, analysis after voice choice | `ANALYSIS_CONCURRENCY` (default 3) |
| `light`    | kept chapter answers (one short AI call)        | `LIGHT_CONCURRENCY` (default 2)    |
| `cleanup`  | every 10 minutes                                | 1                                 |
| `reminders` | every 5 minutes: daily reminders due now ([reminders.md](reminders.md)) | 1                    |
| `email`    | account emails (email check, password reset), queued by the site | 1, `EMAIL_GAP_MS` (400) apart |

Most of an analysis is waiting on Azure and OpenAI, so three run at once (TAL-48). Each try is its own process of about
175 MB, so the worker's memory limit is 1 GB; raise both together. Running two worker containers doubles it.
Recordings with up to 5 minutes of work (`priorityFor` in `config.ts`) go ahead of longer ones, so a short practice
recording never waits behind meetings; the waiting screen's estimate follows the same order.

Account emails go through the `email` queue so a burst of sign-ups never waits on Resend inside the site and goes out
at about two a second; a refused email is tried again (TAL-49). Its payload holds the one-time link, so pg-boss
deletes it an hour after it ends. Without `RESEND_API_KEY` emails go straight to the log, as before. Password hashing
on the site runs at most two at a time (`src/lib/accounts/password-gate.ts`, `PASSWORD_HASH_CONCURRENCY`), so a burst
of sign-ups can't take every thread that pages need.

## Failures

- A problem with the recording (no speech, too few words): failed at once with the learner's message (`LearnerError`).
- Anything on our side (a service down, a crash): tried again after 30 s, then about a minute; after the third try the
  learner reads "a problem on our side, not anything you did". The technical error is in `analysis_jobs.detail`.
- A service that refuses everything until its account is fixed (OpenAI out of credits or quota, a key that no longer
  works; matched in `providerOutage`, `src/lib/jobs/errors.ts`): the job is **paused**, not failed. Its audio stays,
  the learner reads that checking is paused on our side and their recording is safe, and the owner gets one email and
  Slack message a day per provider. Every 10 minutes the oldest paused job is tried again as a probe once it has
  waited long enough (10 minutes, doubling, at most 2 hours); as soon as any job finishes well, every paused job goes
  back in line. After 24 hours the audio is deleted as usual and the learner is asked to record again. In
  "Getting to know you" a recording that failed on our side never counts as one of the learner's tries.
  Work done inside a request has no queue to wait in: a lesson try, a chapter's exercises and a goal preview say it's
  paused on our side (the try isn't counted or charged; `PAUSED` in `errors.ts`) and tell the owner the same way
  (`noteIfOutage` in `src/lib/limits/alerts.ts`). The learner tries again later.
- A try past its limit (5 min + 1.5 x the audio length, at most 4 h; 3 min on `light`) is killed and failed.
- The worker dies mid-job: its heartbeat (30 s) stops, pg-boss puts the job back, and the next worker runs it again.
  The audio is still in the store, so nothing is lost. On a normal stop (deploy) the worker finishes running tries
  first, for up to 100 s (`stop_grace_period: 2m` in compose).

## Clean-up (every 10 minutes)

Deletes uploads waiting for a voice choice and queued audio older than 24 hours (the privacy policy's limit), settles
jobs pg-boss gave up on while no worker was there, and fails recordings left "processing" for 6 hours with no job.

## For the admin dashboard

`analysis_jobs` has, per job: kind, queue, status (`queued`, `running`, `retrying`, `paused`, `done`, `failed`), tries, `queued_at`, `started_at` (latest try), `finished_at`,
`error` (learner's words) and `detail` (technical). Wait = started - queued; run time = finished - started.

## Running it

```bash
npm run db:migrate      # includes pg-boss's tables (schema pgboss)
npm run worker:dev      # bundles src/worker into dist/worker.mjs and runs it with .env.local
```

`npm run build` bundles the worker too; the image runs `node dist/worker.mjs`.

## pg-boss upgrades

pg-boss never creates or changes its own tables (`migrate: false`); they come from `drizzle/0004_pgboss.sql`. After
bumping pg-boss, `npm test` fails until you add a migration:
`npm run db:generate -- --custom --name pgboss_<version>` and paste in `node scripts/pgboss-sql.mjs --from <old version>`.

## Load tests and rehearsals without paid calls

`LLM_PROVIDER=fake` with `TALK_FAKE_LLM=1` (staging only) swaps the AI model for a stand-in that answers at once, for
free, with a plain object that fits each schema (`src/lib/llm/fake.ts`). Add `HESITATION_DETECTION=off` so no OpenAI
transcription runs either, and `ANALYSIS_CACHE=1` so repeated audio is scored by Azure only once. The feedback it gives
is not real: use it to measure the platform (queue, worker, database, pages), never to judge the coaching.

## Paid steps are paid once per recording (TAL-76)

- Before Azure scores a recording, the worker asks the AI model for a tiny answer (`LanguageModel.ready`). If it refuses
  everything (no credit, a dead key), the job pauses before any Azure money is spent.
- Every paid speech result (Azure's scoring, the call audio's transcript, the split by speaker, the filler-word count)
  is kept next to the queued audio
  (`src/lib/analysis/kept.ts`), so a retry or a resumed job reuses them. They're deleted with the audio when the job ends.
- When one of the steps running side by side fails, the others are still waited for, so what they cost isn't lost.
- `test/unit/pay-once.test.ts` runs the whole analysis again and again through an outage and counts what was paid.
- Found 2026-12-19: with OpenAI out of credit, each retry paid Azure in full, 12 to 14 times per recording.
