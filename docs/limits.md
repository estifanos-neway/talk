# Plans and limits

Talk is free with limits, counted in **speaking minutes**: minutes of the learner's own voice sent for scoring, after
silences are cut. Never clips, days or recordings. Code: `src/lib/limits/`. Tables: migration `drizzle/0005_limits.sql`.

## Plans

| Who | Minutes | Period |
| --- | --- | --- |
| Guest (no account) | 5 in total | never renews; plus at most 15 a day for all guests on one network, and in the phone apps 5 in total for all guests on one phone |
| Free account | 60 in the first month, then 15 a month | monthly from the day the account was made |
| Pro | 150 | Stripe's billing period, while it lasts (`billing_plan`) |
| Top-up | +75 each, never expire | used after the plan's minutes (`minute_credits`) |
| Owner (`TALK_OWNER_EMAIL`) and the built-in user | no limit | |

- A recording with more speech than is left is **cut to fit and still analysed**; its page says which part was checked
  (`report.limit`). With less than 5 seconds left the request is refused with a message and one button.
- Minutes are booked once per recording, drill, chapter try or accent try (`speech_usage`, unique per item), only after
  scoring worked: a failure on our side never costs minutes, and a retried job never books twice.
- A guest's minutes move into the account they create (`moveUserData`). They don't count against the new account's
  first month, which starts when the account is made.
- If Pro lapses, the free month counts from when Pro ended.

## Payments

Pro and top-ups are sold through Stripe: see `docs/billing.md`. The webhook writes `billing_plan` (Pro's paid period)
and `minute_credits` (top-ups, idempotent by payment).

`GET /api/limits` returns the caller's minutes (plan, used, left, top-ups, renew date, and the sentences shown on the
record screens). Limit refusals have one shape everywhere: `{ error, limit: { code, action: { label, href } } }` with
status 402 (minutes), 429 (daily or rate) or 503 (free checks paused: a provider's month is spent). Buttons point to `/pricing` (TAL-35) or `/signup`;
for minutes, `action.buy` (`{ item, label }`) names what the site's button buys straight away.

## What learners see (TAL-35)

- **`/pricing`**, open to everyone: Free, Pro and the top-up in speaking minutes, plus plain answers (what a minute is,
  what happens when they run out, when free minutes return). Buttons follow the viewer: visitors start free, guests make
  an account, free accounts get Pro, Pro learners add minutes (never Pro again). `?from=<path>` remembers where they were.
- **Minutes left**: under every record button, on `/plan`, and in the menu (each time it opens).
- **Upgrade prompt** (`src/components/upgrade-prompt.tsx`, words in `upgradeOffer` in `src/lib/limits/words.ts`): when
  minutes are low (a fifth of the plan or less, at least 5 minutes) or used up. Only between lessons (Today, a lesson's
  ending), at most once per browser session (`sessionStorage` `talk:upgrade-prompt`), closable. Guests and unlimited
  accounts never see it.
- **Out of minutes inside a lesson or recording**: the refusal says when new minutes arrive, with a button straight to
  Checkout (`limit.action.buy`) and "See plans". Nothing dead-ends.
- **Practice without a score** (TAL-85, `unscoredNow`): while a limit stops scoring, someone with an account goes on in
  the same lesson player. They listen, say it, and hear themselves next to the example. Nothing is uploaded, nothing
  joins the learner model, and there are no paid calls: the take stays in the browser, example voices come only from
  those already made (`/api/speech?...&stored=1`) or else from the browser's own voice, and a lesson that isn't made yet
  waits ("This one waits", with something else to practise from `freeStop`). Steps count towards the daily goal. A
  chapter's last check stays open until it can be scored; a slip from "Quick fixes" counts as practised. Guests see the
  invite to make an account instead.
- **Free recordings paused** (a provider's month is spent) or **no minutes left** before the first talk: "Getting to
  know you" says so before anyone talks (`refusalNow` in `src/lib/limits/index.ts`), never after. While paused it shows
  the day free recordings are back at the latest and "Email me when it's open" (`/api/reopen`, table `reopen_notes`).
  The worker sends that one email, 5 every 10 minutes, once free recordings work, and deletes the address
  (`src/lib/limits/reopen.ts`).
- **After paying** Stripe returns to `/plan/done?next=<path>`, whose "Keep going" button goes back to that page.

## Spending limits and alerts

There is no daily pool shared by free accounts or guests (owner's decision, 1 December 2026: a busy hour or a wave of
sign-ups must not lock everyone out). The limit on spending as a whole is the monthly limit the owner sets at each
provider, mirrored in `TALK_OPENAI_MONTHLY_USD` and `TALK_AZURE_MONTHLY_USD` (both 10 to start). Spending comes from
the usage log (`usage_events`), in US dollars. Calls OpenAI refuses aren't billed and aren't logged. Checked against
the providers' own cost pages for December 1-25, 2026: Azure within 1%; OpenAI's prices are in `src/lib/pricing.ts`.

| What | When | Env |
| --- | --- | --- |
| The owner is told | a provider's month passes 50%, 80% and 100% of its limit, once each | `TALK_OPENAI_MONTHLY_USD`, `TALK_AZURE_MONTHLY_USD` |
| The owner is told | one hour spends 5% of a provider's month (36 times the even pace), at most once a day | `TALK_FAST_HOUR_SHARE` |
| The owner is told | Azure and OpenAI together are on course to pass the month's budget, at 80% of it, and at 100%, once each | `TALK_BUDGET_MONTHLY_USD` (50), `TALK_PROMOTION_MONTHLY_USD` (10) |
| The owner is told | OpenAI's prepaid credit is estimated to last a week or less, or is under $1, once per top-up | `TALK_OPENAI_CREDIT`, `TALK_OPENAI_OTHER_DAILY_USD` |
| Free and guest checks pause | a provider's month is at 100% | |
| One account stops for the day | guest $0.40, free $1.50, Pro $4 | `TALK_GUEST_ACCOUNT_DAILY_USD`, `TALK_FREE_ACCOUNT_DAILY_USD`, `TALK_PRO_ACCOUNT_DAILY_USD` |

- Warnings go by email to `TALK_OWNER_EMAIL` and, when `TALK_ALERT_SLACK_WEBHOOK` is set, to Slack (#talk-alerts).
  Code: `src/lib/limits/alerts.ts`. Each is stored once (`limit_alerts`), logged as `[limits] ALERT`, and named in
  `/api/health` under `notices` (names only, such as `openai-month-80` or `azure-fast`). The worker checks every 10
  minutes and the health page whenever it is read.
- **The month's budget** is one number, everything included. What's left after promotion is for Azure and OpenAI
  together, and everyone's spending counts, the owner's own recordings too (the message says how much of it is his).
  "On course" is the month so far plus the last 7 days' pace for the days left, once a fifth is spent. It stops nothing.
  The figures are Talk's estimates from this server's usage log, so staging's checks aren't in them.
- **OpenAI's credit**: OpenAI has no supported way to read the balance (checked December 2026), so it's estimated.
  After each top-up, set `TALK_OPENAI_CREDIT` to the balance and the date it was read, like `20@2027-01-05`, and
  restart web and worker. Talk takes off its own spending since that day and `TALK_OPENAI_OTHER_DAILY_USD` a day for
  other projects on the same account. Not set: no early warning, only the "refusing requests" one when it runs out.
  Code: `src/lib/limits/budget.ts`.
- Pro and the owner are never paused by Talk. At 100% the provider itself may start refusing requests.
- **Raising a limit** (spending money, so the owner does it): raise it at OpenAI or Azure, then set the matching
  `TALK_*_MONTHLY_USD` on the server with `sudo talk-secret set` and restart web and worker.
- What still bounds abuse: each person's speaking minutes, one account's daily spending, guest minutes per network
  (and per phone in the apps), and the rate and sign-up limits below.

## Guests in the phone apps

Deleting the iPhone or Android app and installing it again makes a new guest, so the apps also send an ID for the
phone that survives a reinstall: before the site loads, the native code sets the cookie `talk_device` (iPhone: a
random ID kept in the keychain, "this device only"; Android: `ANDROID_ID`, fixed per phone, user and signing key;
both hashed on the phone). The site hashes it again (`hashDevice` in `src/lib/limits/meter.ts`) and keeps only that,
in `speech_usage.device` on guests' rows. Then:

- All guests on one phone share one guest's minutes, in total (`TALK_GUEST_DEVICE_MIN`, default 5). A fresh install
  on a phone that used them shows the guest limit at once; the refusal code is `guest-device` (402).
- At most `TALK_GUESTS_PER_DEVICE_DAILY` (default 3) new guests per phone a day (rate bucket `guestDevice`).
- Android backups are off (`allowBackup="false"`), so a reinstall starts clean rather than restoring an old guest.
- The website sends no device ID and keeps the network limits only. Accounts are not limited per phone.

## Rate limits and sign-up

- Per person (or per address when signed out), counted in PostgreSQL (`rate_limits`): recordings 20/h, uploads 10/h,
  voice choices 20/h, drills and accent tries 120/h, chapter tries 150/h, steps 300/h, spoken examples 300/h, desktop
  sign-in codes 10 per 10 min per address, the desktop app opening its own window 60/h (30 per 10 min per address with a
  key that doesn't work). Sign-in and sign-up limits are Better Auth's (`docs/accounts.md`).
- Email sign-up refuses throwaway domains (`src/lib/accounts/disposable-domains.json`, refresh with
  `node scripts/update-disposable-domains.mjs`) and allows 5 sign-ups per network per day
  (`TALK_SIGNUPS_PER_NETWORK_DAILY`), counted from the sign-in log. Turnstile runs when its keys are set.

## Admin

The view `account_usage` has one row per person: plan, speaking minutes today and in the last 30 days, spend today and
in the last 30 days, top-up minutes left. The admin dashboard (TAL-16) reads it.
