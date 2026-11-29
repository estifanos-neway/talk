# Accounts

Talk's accounts run on [Better Auth](https://www.better-auth.com) with sessions in PostgreSQL.

## Where things are

| What | Where |
| --- | --- |
| Server setup (providers, emails, hooks, guests) | `src/lib/accounts/auth.ts` |
| Settings read by pages (password length, Google on/off, Turnstile) | `src/lib/accounts/config.ts` |
| Emails (Resend, or the log without a key) | `src/lib/accounts/email.ts` |
| Desktop keys and the one-time sign-in code | `src/lib/accounts/desktop.ts` |
| Who is asking (pages: `currentUserId()`, routes: `requestUserId(request)`) | `src/lib/current-user.ts`, `src/lib/auth.ts` |
| Tables | `user`, `auth_session`, `auth_account`, `auth_verification`, `desktop_keys`, `sign_in_events` in `src/lib/db/schema.ts` (migration `drizzle/0002_accounts.sql`) |
| Screens | `/login`, `/signup`, `/check-email`, `/forgot-password`, `/reset-password`, `/desktop/connect`, `/connect` |
| Better Auth's endpoints | `/api/auth/*` |

## How it behaves

- **Email and password.** Sign-up sends an email with a link; the account can't sign in until the link is opened (a
  new link is sent when someone tries). The link signs them in and lands on `/check-email?verified=1`, which sends
  them to Today, where someone new sees the first steps. Passwords: 8 to 128 characters, hashed by Better Auth.
- **Password reset.** `/forgot-password` sends a link that works for an hour; it looks the same whether or not the
  address has an account. Saving a new password signs that account out everywhere.
- **Google.** Shown only when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. Callback URL:
  `<BETTER_AUTH_URL>/api/auth/callback/google`. A Google sign-in to an address that already has a password joins the
  two. The Google app stays in Testing (only listed test users) until it's published, which needs the live `/privacy`.
- **Desktop app.** "Sign in with Talk" in the app opens `/desktop/connect` in the browser; one tap sends a one-time
  code (2 minutes, one use) to the app on that computer, which swaps it for its own key at `/api/desktop/exchange`.
  Keys are stored as hashes, listed on the Connect page and can be disconnected there. The old shared
  `TALK_API_TOKEN` no longer works.
- **Sign-in log.** Every attempt (password, sign-up, email link, Google, reset) goes to `sign_in_events` with the
  account id when one matched, the outcome and the IP. Never the typed email or password. Pruned after the policy's
  log retention (30 days). For the admin dashboard (TAL-16).
- **Bot check and limits.** Cloudflare Turnstile on sign-up, sign-in and reset requests when `TURNSTILE_SITE_KEY` and
  `TURNSTILE_SECRET_KEY` are set. Better Auth's rate limits (in production): 10 sign-ins per 10 minutes and 10
  sign-ups an hour per IP, 5 reset or email-check requests an hour.

## Guests (people without an account)

Better Auth's anonymous plugin is on: `POST /api/auth/sign-in/anonymous` makes a guest user with a session, and
every table keys on the user id, so a guest is an ordinary user. When a guest signs up or signs in, `moveEverything`
moves all their rows and audio into the account in one step, then the empty guest is removed. Nothing removes a guest
on a timer. Where both have the same row (a setting, a voice, a chapter's content or step) the account's wins; the
path moves only when the account has none. The screens that start someone as a guest come with TAL-38.

One gap for TAL-38: with the email check on, the move happens when the email link is opened in the same browser the
guest used. Opened elsewhere, the guest data stays with the guest until they sign in from their first browser.

## The data from before accounts

Everything recorded before accounts belongs to the built-in user `owner`. Set `TALK_OWNER_EMAIL` to the owner's
address: when that address is checked (email link or Google), the built-in user's data and audio move into that
account. Until then the built-in user keeps it.

## Settings on the server

| Name | Needed | Notes |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | yes, in production | `openssl rand -base64 32 \| sudo talk-secret set BETTER_AUTH_SECRET` |
| `BETTER_AUTH_URL` | yes, in production | the public address, e.g. `https://talk.estifanos.dev`; changes with the domain move |
| `TALK_OWNER_EMAIL` | for the switch | the owner's email |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | for Google | already on the server |
| `RESEND_API_KEY`, `EMAIL_FROM` | for emails | key already on the server; sender defaults to `hello@talk.estifanos.dev` (domain verified in Resend) |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | for the bot check | |

`TALK_PASSWORD` and `TALK_API_TOKEN` are no longer read and can be removed after the switch.
