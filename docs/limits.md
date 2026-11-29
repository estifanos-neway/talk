# Plans and limits

Talk is free with limits, counted in **speaking minutes**: minutes of the learner's own voice sent for scoring, after
silences are cut. Never clips, days or recordings. Code: `src/lib/limits/`. Tables: migration `drizzle/0005_limits.sql`.

## Plans

| Who | Minutes | Period |
| --- | --- | --- |
| Guest (no account) | 5 in total | never renews; plus at most 15 a day for all guests on one network |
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
status 402 (minutes), 429 (daily or rate) or 503 (today's free cap). Buttons point to `/pricing` (TAL-35) or `/signup`;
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
- **After paying** Stripe returns to `/plan/done?next=<path>`, whose "Keep going" button goes back to that page.

## Spending caps

From the usage log (`usage_events`), in US dollars, per UTC day. Defaults sit under the providers' monthly limits
(`TALK_OPENAI_MONTHLY_USD`, `TALK_AZURE_MONTHLY_USD`, both 10 to start):

| Cap | Default | Env |
| --- | --- | --- |
| All free accounts together, per day | 45% of a day's share of the provider limits ($0.30) | `TALK_FREE_DAILY_CAP_USD` |
| All guests together, per day | 15% ($0.10) | `TALK_GUEST_DAILY_CAP_USD` |
| One account per day | guest $0.40, free $1.50, Pro $4 | `TALK_GUEST_ACCOUNT_DAILY_USD`, `TALK_FREE_ACCOUNT_DAILY_USD`, `TALK_PRO_ACCOUNT_DAILY_USD` |
| A provider's month | free and guest checks stop at 95% | |

At 80% of a cap, and when it is reached, a warning is stored once (`limit_alerts`), logged as `[limits] ALERT`, and
named in `/api/health` under `notices` (names only, no amounts) so the server agent sees it. Pro and the owner are
never stopped by the free caps. **These defaults are tiny on purpose: raise the provider limits and these env values
together before inviting people** (raising a limit is spending money, so the owner does it).

## Rate limits and sign-up

- Per person (or per address when signed out), counted in PostgreSQL (`rate_limits`): recordings 20/h, uploads 10/h,
  voice choices 20/h, drills and accent tries 120/h, chapter tries 150/h, steps 300/h, spoken examples 300/h, desktop
  sign-in codes 10 per 10 min per address. Sign-in and sign-up limits are Better Auth's (`docs/accounts.md`).
- Email sign-up refuses throwaway domains (`src/lib/accounts/disposable-domains.json`, refresh with
  `node scripts/update-disposable-domains.mjs`) and allows 5 sign-ups per network per day
  (`TALK_SIGNUPS_PER_NETWORK_DAILY`), counted from the sign-in log. Turnstile runs when its keys are set.

## Admin

The view `account_usage` has one row per person: plan, speaking minutes today and in the last 30 days, spend today and
in the last 30 days, top-up minutes left. The admin dashboard (TAL-16) reads it.
