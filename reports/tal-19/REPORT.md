# TAL-19 release proof: report

29 November 2026, 18:07–20:20 UTC. Build thread for Linear TAL-19. Screenshots are in `shots/` (the full set of 221 is
on the server in `~/projects/talk/reports/tal-19/`). The scripts that drove every run are in `scripts/`.

**Verdict.** 9 of 11 boxes pass. Two are open:

- the stopped-container drill can't report to Slack until the server agent is installed (TAL-15);
- Google sign-in and the real Cloudflare check on the live site need a person (TAL-47, 2 minutes).

Six bugs found and fixed: PRs #36–#41, all merged. Production runs `sha-8cb1403`.

## Where each test ran

| | Where | Why |
| --- | --- | --- |
| Learner journeys (boxes 1–3), free limit | **staging** (`talk-staging`, same image as live), through `https://staging.talk.estifanos.dev` | The live site's Cloudflare check stops automated browsers, as it should. Paid checks for test learners would also eat the live free-tier caps |
| Stripe (box 5) | a local Talk server with the live **test-mode** key (`systemd-run -p EnvironmentFile=/etc/talk/talk.env`, ports 3420/3421) | What `scripts/stripe-e2e.mjs` is built for; Stripe test mode, no real money |
| Load (box 6) | staging on 127.0.0.1:3400, stand-in AI, cached speech | No paid calls for the bulk of the load |
| Drills (box 7) | stopped container and restore: **production**; rollback: staging | A deliberately broken deploy on live would mean minutes of downtime |
| Fixes | merged and deployed to **production** | |

Staging had real AI (OpenAI `gpt-6.2-sol`, Azure) for boxes 1–4. For load it used the stand-in model from PR #37.
Staging used Cloudflare's always-pass Turnstile test keys, so the widget and the server-side check were exercised. Staging is stopped again.

## The boxes

| # | Box | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Fresh sign-up (email and Google), consent, record, feedback within minutes, phone and desktop | **Pass (email)**; Google and live Turnstile: TAL-47 | 2 learners (Pixel 7 and 1366 px): sign-up form, email link (6.3–6.5 s from submit to signed in), consent dialog, 30 s warm-up. Real feedback ("Listen to this bit") **~60 s** after finishing; then level, path, daily goal, Today. Shots `d-0*`, `p-0*`. The live sign-up page shows the real Cloudflare check: `x-prod-signup.png` |
| 2 | 8+ sessions over a simulated week; path, issues, progress update; no dead ends | **Pass** | 9 sessions each over 7 simulated days (every timestamp of the two test learners moved back one day per day, `scripts/shift.sh`). 30+ lesson runs, 42 recordings. Path stops finished (3 each), minutes spoken 6 and 8, practice logged on 5 days each, "yesterday was a rest day" shown, the goal ring hit "20 of 10 min done". The main pages (Today, Path, Issues, Progress, Recordings, Plan, Settings) were checked every day with no server errors. One client-side error screen in ~30 sessions (TAL-50, has Reload and Back) |
| 3 | Guest tries a lesson, hits the guest limit, creates an account, keeps the work; daily goal, rewards, Progress, reminder | **Pass** (after PR #39) | Guest from `/welcome` "I'm new here", warm-up with real feedback. At 297 s used: "You've used the 5 free minutes you get without an account… Everything you've done moves into it" and "Create a free account". After sign-up the recording and minutes moved and the guest row was removed. **Bug:** the email link in the same browser left them signed out on `/welcome`. Fixed in PR #39 and re-checked on staging: lands on `/start`, signed in. Reminder: an email reminder went out at the chosen time on day 0, again on the next simulated day, at most once a day (`reminders.sent` 1→6 over the week). Low-minutes prompt on Today: `wend-d-prompt-today.png` |
| 4 | Free limit: right message, upgrade prompt, not charged | **Pass** | Learner with 15 s left recorded 54 s: 15 s analysed and booked, so the month reached exactly 60:00 (`report.limit = {analysedSec: 15, recordedSec: 54}`). The next try was refused: "You've used your 60 free minutes for this month. 15 more arrive on 29 December. Pro gives you 150 minutes a month." with Get Pro and See plans. No AI or speech call and no booking after the refusal (`usage_events` unchanged). Shots `l-04-result`, `l-05-refused`. Stuck-in-onboarding edge case: TAL-51 |
| 5 | Stripe test mode from the pricing page and a prompt: Pro, top-up, cancel, failed card, minutes within a minute | **Pass** | `scripts/stripe-e2e.mjs`: **18/18** (Pro 44.8 s to 150 min, portal instead of a 2nd subscription, top-up +75 at once, declined card 4000 0000 0000 0002 refused with nothing added, refund takes 75 back, cancel keeps Pro to period end, full refund ends Pro, failed renewal past_due and recorded). UI run (`scripts/stripe-ui.mjs`): **6/6**. Get Pro on `/pricing` and Get Pro on the out-of-minutes message each opened Checkout, took 4242, and returned to `/plan/done`. "Keep going" went back to the page the learner came from. Pro with 150 min arrived **14–15 s** after paying. Shots `s-0*` |
| 6 | Load: 30 sign-ups + 10 recordings at once; site answers; all finish; other project undisturbed; measure the limit | **Pass** | 30/30 sign-ups in 3.0 s, 10/10 recordings done (last 38 s), site probe 0 failures, p95 44 ms. Host never below 3.6 GB available, no swap-out. The other project's processes and `echo-db` ran throughout. Limit: see below |
| 7a | Drill: a failed deploy rolls back by itself | **Pass** (new script, PR #41) | Nothing existed to run (`talk-ops` isn't built), so I wrote `infra/bin/talk-deploy`. Staging drill with a broken image: web unhealthy, rolled back to `sha-6be951e`, healthy 13 s after the failed check (exit 1). Real deploys: staging 43 s, production `sha-8cb1403` 59 s including the backup |
| 7b | Drill: stopped container noticed, fixed, reported in Slack | **Partly**: noticed yes; fixed only on crash; Slack no | `docker stop talk-worker-1` on production: `talk-health` reported "container worker is not running" **30 s** later. A crashed worker process (killed from the host) was restarted by Docker in **1 s**. A *stopped* container stays down and nothing posts to Slack: the server agent, bridge and Slack app aren't installed (TAL-15, TAL-27, TAL-28). I restarted the worker by hand after the drill |
| 7c | Drill: last night's backup restores into a scratch database, counts match | **Pass** (today's backup) | No nightly backup has run yet: the timers start tonight at 02:00. Took a fresh pgBackRest diff to Backblaze, then `infra/bin/talk-restore-test`: "Restore drill passed: **31 tables**, row counts match production" in 19.6 s |
| – | Every problem fixed or filed with a reason it can wait | **Pass** | Below |
| 8 | Test accounts marked as test | **Pass** (PR #36) | New `user.is_test`. Sign-ups at `resend.dev`, `example.*`, `*.test` are marked on creation; the admin dashboard leaves test accounts and their rows out of every number (live in `talk-admin`). Staging: 816 test accounts. Production: no test accounts were made there (the 3 e2e Stripe accounts lived in scratch databases). Nothing was deleted |

## This server's limit (shared 2 vCPU, 7.8 GB)

Measured on staging with the stand-in AI and cached speech, so the numbers are the platform's own:

| At once | Sign-ups OK | Slowest sign-up | Recordings done | Last recording | Site probe p95 / worst | Lowest memory available | Swap out |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 30 + 10 | 30/30 | 2.9 s | 10/10 | 38 s | 44 / 152 ms | 4.1 GB | 0 |
| 60 + 20 | 60/60 | 6.1 s | 20/20 | 57 s | 110 / 216 ms | 4.0 GB | 0 |
| 120 + 40 | 120/120 | 11.5 s | 40/40 | 120 s | 58 ms / **11.3 s** | 4.0 GB | 0 |
| 200 + 60 | 200/200 | 20.9 s | 60/60 | 183 s | 74 / 920 ms | 3.8 GB | 0 |
| 400 + 100 | 400/400 | **38.9 s** | 100/100 | 321 s | 86 ms / 1.4 s | 3.7 GB | 0 |

Nothing failed at any step. Talk's containers peaked at web 444 MB, worker 170 MB, postgres 86 MB, and load average reached 6.1. Where it starts to struggle:

1. **Scoring is one job at a time.** With real AI a recording takes **45 s** (max 60 s) in the worker and a lesson try **22 s**. That gives roughly **80 recordings or 160 lesson tries an hour**. Ten recordings sent together: the last is ready after about 8–10 minutes. Several learners in lessons at the same moment wait for each other. This is the first limit people will feel (TAL-48).
2. **Sign-ups are CPU-bound** at about 10 a second (password hashing). From about **100 at once** people wait more than 10 s, and pages can stall for seconds (TAL-49).
3. **Account emails** go out at Resend's rate (about 2 a second). Bursts got 429 and those emails were lost; PR #40 retries them.
4. Memory and swap were never the limit. The Talk stack stayed far under its 3 GB budget.

In plain words: for a quiet launch (a handful of people practising at once, sign-ups trickling in) this server is fine. Above about 5 learners scoring at the same moment, waits grow. Fix TAL-48 before inviting people in numbers.

## Spend

| | Calls | Cost |
| --- | --- | --- |
| OpenAI (coach and content `llm`, transcription, speech) | 39 | **$0.31** |
| Azure Speech | 19 | **$0.13** |
| Stripe | test mode | $0 |
| **Total** | | **≈ $0.45** of the $10 + $10 caps |

These are the `usage_events` costs on staging since 18:00, an upper bound. Production made no paid calls for the proof. Load runs used the stand-in model and cached speech.

## Pull requests (all merged, CI green)

| PR | What |
| --- | --- |
| #36 | `user.is_test` + admin dashboard leaves test accounts out (migration `0011_test_accounts`) |
| #37 | Stand-in AI model for load tests on staging (`LLM_PROVIDER=fake` + `TALK_FAKE_LLM=1`) |
| #38 | **Bug:** the image had no ffmpeg, so no voice clips were ever saved ("Listen to this bit" had nothing to play) and mp3/m4a uploads failed |
| #39 | **Bug:** a guest who signed up by email and opened the link in the same browser landed signed out |
| #40 | **Bug:** Resend 429s silently dropped email checks in a burst; now retried with backoff |
| #41 | `infra/bin/talk-deploy`: deploy with automatic rollback, drilled |

Also fixed on the server: production had no `LLM_PROVIDER` / `OPENAI_MODEL`, so analysis would have fallen back to Anthropic with no key. Both are now set (`openai`, `gpt-6.2-sol`) with `talk-secret`.

## Linear issues filed

| Issue | | Why it can wait / what's needed |
| --- | --- | --- |
| TAL-46 | OpenAI account had no credits: every analysis failed | Needs Estifanos. **Done:** he topped up at 18:32 |
| TAL-47 | 2-minute live check: email sign-up past Cloudflare, and Google | Needs Estifanos (a person and a Google account) |
| TAL-52 | `/srv/talk/repo` can't pull (private repo, no key) | Needs Estifanos: a read-only deploy key |
| TAL-48 | Worker scores one thing at a time | Fine for a quiet launch; fix before growth |
| TAL-49 | Sign-up bursts stall the site; emails at Resend's pace | No launch brings 100 sign-ups in one second |
| TAL-50 | Client error screen once after a lesson; client errors not recorded | 1 in ~30 sessions; Reload works |
| TAL-51 | Out of minutes inside "Getting to know you": no "Move on" | Rare for accounts; guests have a way on |
| TAL-15 (comment) | Drill results for the server agent | `talk-ops deploy` can call `talk-deploy`; Slack reporting waits for the agent |

## For Estifanos

- **2 minutes:** TAL-47 (sign up on your phone on the live site, by email and by Google) and TAL-52 (deploy key).
- About 90 email checks went to made-up `@talk.test` addresses through Resend during the first two load runs. That stopped once I switched staging's email off. If Resend shows bounces for 29 Nov 19:42–19:45 UTC, that was me. No real person was emailed.
- Test accounts are all marked `is_test` and none were deleted. Deleting them is your call.
- Staging's env now has the dev OpenAI/Azure keys, `ANALYSIS_CACHE=1`, the stand-in model (`LLM_PROVIDER=fake`), Cloudflare's test Turnstile keys and higher sign-up limits. That is useful for future rehearsals; switch `LLM_PROVIDER` back to `openai` for a real-AI run.
