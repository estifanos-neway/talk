# Daily reminder

One gentle nudge a day for learners who turn it on (Linear TAL-39). Code in `src/lib/reminders/`.

## On by default for accounts (owner's decision, 2026-12-19)

- A new account (not a guest, not a test address) starts with the reminder on, by email at 19:00 in their time
  zone (`reminderOnByDefault`, from the sign-up hook in `src/lib/accounts/auth.ts`). Migration
  `0013_reminder_on_by_default` did the same for existing checked accounts that had never chosen.
- Email goes only to checked addresses (`remindersOn` filters on `email_verified`). A choice made in Settings or by
  the email's link is never overridden.

## What the learner sees

- **Settings > Daily reminder**: one switch turns it on or off. It starts at the half hour the learner usually
  practises (7 PM without a habit to go by). When on: the time (every half hour, 06:00 to 22:00, in their own time
  zone) and the way: a **notification** on this device, or an **email** (accounts only; guests have no address).
- The reminder names the next stop on the path and its minutes ("4 minutes to today's goal / Pause at the end of a
  thought is next. About 4 min."). Three wordings take turns so it doesn't wear out. No emoji, no guilt.
- Someone whose recordings are all calls and dictation, with no lesson done, gets the next thing to work on without
  the goal's minutes: calls don't fill the goal.
- Tapping it, or the email's Continue button, opens `/continue`, which goes straight to what Today's Continue opens.
- A short **"Today's goal, done"** note when a talk recorded in the desktop app (dictation) meets the goal, as a
  notification only, once a day, and not if Today already showed the goal moment.
- Every email ends with "Stop these reminders" (`/reminders/off?t=<token>`, works without signing in) and carries
  `List-Unsubscribe` + one-click (`POST /api/reminders/off?t=<token>`) for the mail app's own button.

## "Your feedback is ready" email (`feedback.ts`, TAL-78)

- When a recording from the desktop app (dictation or a call) is checked, the worker emails the learner (accounts
  only) a short note with the coach's summary and a "See your feedback" button. At most one a day, never between
  22:00 and 08:00 in their time zone. Files uploaded on the site don't send it: that learner is watching.
- Feedback that is ready at night, or after the day's reminder email, waits (`app_state.feedback_email_waiting`) and goes
  out from 08:00, unless they have opened their recordings by then. The reminders' run sends it (`sendWaitingFeedback`).
- It carries the same "Stop" link as the reminder (a reminder row, switched off, is made for its token). That link
  turns off both; turning the reminder on in Settings brings the feedback email back (`app_state.feedback_email`).
- The desktop app also shows one "Your feedback is ready" notification a day for dictation, with a sound.
- **"Your minutes for this month are used"** (`minutesUsedNote`): the desktop app's recordings are refused once the
  minutes are used, and someone who never opens the site wouldn't know. One email per month of minutes, sent when a
  recording is refused, with the same rules and stop link. The app also shows a notification, once a day.
- **Free recordings paused** (a provider's month is spent): the desktop app says so once per pause (`onPaused`), keeps
  the recordings on the computer and shows that in its menu. No email: when the pause ends the app sends them by
  itself, and "Your feedback is ready" follows.
- Why: the owner used the desktop app for nine days and heard nothing from Talk.

## When it stays quiet (`schedule.ts`)

- **One unasked email a day in all.** The reminder and the emails above claim the same `app_state.feedback_email_day`
  before sending, so a day with a feedback email has no reminder email.
- None in the first three hours after signing up, and none while a limit stops them from practising (minutes used, or
  free checks paused): `refusalNow` in `src/lib/limits/`. It starts again by itself when new minutes arrive.
- **Slower for someone who stays away** (TAL-84): after 7 reminders in a row without opening Talk, one a week; after 4
  weekly ones, none, and the last one says so. Any page opened while signed in makes it daily again (`cameBack`, from
  `src/lib/current-user.ts`). Only the count of unanswered reminders is kept (`app_state.reminders_unanswered`), never
  when someone visited. Days without a reminder for another reason don't count.
- At most one a day: `reminders.last_sent_day` is claimed in one UPDATE before sending, so overlapping runs can't
  send twice. A failed send isn't retried that day.
- None once today's goal is met, and none on a rest day (the goal already met on 5 days this week).
- None more than two hours late (worker down at the chosen time).

## How it runs

- The worker runs the `reminders` queue every 5 minutes (pg-boss cron, `REMINDERS_CRON`). It reads everyone with the
  reminder on and their time zone (app_state `time_zone`), and sends to those whose local time has come.
- Notifications are Web Push (`web-push`, service worker `public/sw.js`). A browser the push service reports as gone
  is deleted. If no browser can take it any more, the reminder goes by email when the learner has an account.
- Emails go through Resend (`src/lib/accounts/email.ts`). Links use `BETTER_AUTH_URL`, so the worker needs it too.

## Server setup

Notifications need a VAPID key pair (free, made once). Without it, Settings offers email only.

```bash
npx web-push generate-vapid-keys --json        # prints {"publicKey": "...", "privateKey": "..."}
printf '%s' "<publicKey>"  | sudo talk-secret set VAPID_PUBLIC_KEY
printf '%s' "<privateKey>" | sudo talk-secret set VAPID_PRIVATE_KEY
# optional: VAPID_SUBJECT (default mailto:hello@talk.estifanos.dev)
```

Both the web app (Settings shows the public key) and the worker (signs the pushes) read them. Changing the pair later
breaks every saved browser until learners turn notifications on again, so keep it.

## Data

- `reminders`: one row per learner (on, time, way, unsubscribe token, last days sent, count for wording).
- `push_subscriptions`: one row per browser. Both cascade on account deletion, move with a guest into their account
  (the account's own reminder wins) and are in "Download my data" (without the token or keys).
