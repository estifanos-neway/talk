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
- **Google.** Shown only when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set and the ID looks like a client ID
  (`<number>-<letters>.apps.googleusercontent.com`; a `GOCSPX-` secret saved as the ID hides the button and logs an
  error, since it would otherwise go out in the address bar). Callback URL:
  `<BETTER_AUTH_URL>/api/auth/callback/google`. A Google sign-in to an address that already has a password joins the
  two. The Google app stays in Testing (only listed test users) until it's published, which needs the live `/privacy`.
- **Phone app and Google.** Google refuses sign-ins inside the app's web view, so in the phone apps the Google button
  runs the Google step in Apple's sign-in sheet (iPhone) or a Chrome Custom Tab (Android) and hands the session back
  with a one-time token (2 minutes, one use): `src/lib/accounts/app-auth.ts`, `/api/app-auth/*`, and `WebAuthPlugin`
  in `mobile/ios/App/App/SceneDelegate.swift` and `mobile/android/app/src/main/java/app/talk/mobile/WebAuthPlugin.java`.
- **Desktop app.** "Sign in with Talk" in the app opens `/desktop/connect` in the browser; one tap sends a one-time
  code (2 minutes, one use) to the app on that computer, which swaps it for its own key at `/api/desktop/exchange`.
  This is the only way a computer gets a key (no keys to copy, no server address to pick, since TAL-73). Keys are
  stored as hashes, listed on the Connect page and can be disconnected there. The old shared `TALK_API_TOKEN` no
  longer works.
  The app's window shows Talk itself, so it swaps its key for a normal session at `/api/desktop/session`
  (`src/lib/accounts/desktop-session.ts`; the plugin's own endpoint is server-only). Such a session's user agent ends in
  `TalkDesktop/<key id>`: disconnecting the computer ends its window's sessions too.
- **Sign-in log.** Every attempt (password, sign-up, email link, Google, reset) goes to `sign_in_events` with the
  account id when one matched, the outcome and the IP. Never the typed email or password. Pruned after the policy's
  log retention (30 days). For the admin dashboard (TAL-16).
- **Bot check and limits.** Cloudflare Turnstile (widget mode Invisible in the Cloudflare dashboard since 2026-12-01, so nobody sees a box; Cloudflare requires the privacy policy to link its Turnstile Privacy Addendum, `TURNSTILE_PRIVACY_URL`) on sign-up, sign-in and reset requests when `TURNSTILE_SITE_KEY` and
  `TURNSTILE_SECRET_KEY` are set. Better Auth's rate limits (in production): 10 sign-ins per 10 minutes and 10
  sign-ups an hour per IP, 5 reset or email-check requests an hour.

## Guests (people without an account)

Better Auth's anonymous plugin is on: `POST /api/auth/sign-in/anonymous` makes a guest user with a session, and
every table keys on the user id, so a guest is an ordinary user with limits. Nothing removes a guest on a timer.

- **Starting.** Opening Talk without a session shows `/welcome` ("Explore Talk" / "Sign in" / "Create an account"). "Explore
  Talk" makes a guest (Turnstile when its keys are set; at most `TALK_GUESTS_PER_NETWORK_DAILY`, default 8, new
  guests per network a day, and in the phone apps 3 per phone, see `docs/limits.md`) and goes to `/start`, "Getting to know you" (`src/lib/onboarding/`): why you're here,
  a warm-up talk, a second ask if needed, one fix in your own voice, your level, then the path. New accounts with no
  recordings go through the same steps. The reason picked becomes the first goal, without an AI call.
  **Skip** (every step but the last) leaves all of them for good: a guest is asked "Have you used Talk before?" and goes to
  sign in or to Today; a new account goes to Today with the default daily goal.
- **While a guest.** A small "Sign in" beside the menu and a box in the menu (no Sign out: they couldn't get back).
  Invite card after the first fix, after the first full stop, then at most once a day after a win
  (`src/lib/guest/invites.ts`). Uploads work; the desktop app needs an account (`/connect` and `/desktop/connect`
  say so, and desktop codes are refused for guests). Limits: 5 speaking minutes, 15 a day per network, and in the
  phone apps 5 in total per phone (`docs/limits.md`); when they're used, Today and the path show "You've come a long way".
- **Signing up or in.** `moveEverything` moves all their rows and audio into the account in one step, then the
  empty guest is removed. Where both have the same row (a setting, a voice, a chapter's content or step) the
  account's wins; the path moves only when the account has none. Google and password sign-in move at once. An
  email sign-up remembers which guest asked (`saveGuestClaim`, in `auth_verification`, lapses with the link), so the
  move also happens when the email link is opened in another browser.

## The data from before accounts

Everything recorded before accounts belongs to the built-in user `owner`. Set `TALK_OWNER_EMAIL` to the owner's
address: when that address is checked (email link or Google), the built-in user's data and audio move into that
account. Until then the built-in user keeps it.

## Settings on the server

| Name | Needed | Notes |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | yes, in production | `openssl rand -base64 32 \| sudo talk-secret set BETTER_AUTH_SECRET` |
| `BETTER_AUTH_URL` | yes, in production | the public address, e.g. `https://talk.estifanos.dev`; changes with the domain move; the addresses before it then hand people over (`src/lib/site-address.ts`) |
| `TALK_OWNER_EMAIL` | for the switch | the owner's email |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | for Google | already on the server |
| `RESEND_API_KEY`, `EMAIL_FROM` | for emails | key already on the server; sender defaults to `hello@talk.estifanos.dev` (domain verified in Resend) |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | for the bot check | |

`TALK_PASSWORD` and `TALK_API_TOKEN` are no longer read and can be removed after the switch.

## Test accounts

`user.is_test` marks accounts made by release proofs and load tests (migration `drizzle/0011_test_accounts.sql`). The
admin dashboard leaves them, and everything they did, out of its numbers. Sign-ups at `resend.dev` (Resend's test
inboxes, e.g. `delivered+tal19-a@resend.dev`), `example.com/.net/.org` or any `*.test` domain are marked when they are
created (`src/lib/accounts/test-accounts.ts`); a test guest that signs up makes a test account. Others can be marked by
hand: `UPDATE "user" SET is_test = true WHERE id = '...'`. Test accounts are never deleted without the owner's yes.
