# Multiple users: design, migration, rollback

Status: built and tested on branch `multi-user`, **not deployed**. Nothing in `~/.talk` has been changed.

## In one paragraph

Each account gets its own data folder with its own `talk.db`, clips and audio. A small `accounts.db` in the data
folder holds who can sign in. The owner's folder is the data folder itself, so your existing data stays exactly where
it is: the migration only adds `accounts.db` (after a backup). Until that file exists, Talk runs single-user, exactly
as today. Deploying the code alone changes nothing you can see; running the migration switches accounts on.

## Design

### Where each account's data lives (why a folder per account, not a `user_id` column)

```
~/.talk/                       the owner's data folder (unchanged: talk.db, clips/, cache/, pending-audio/)
~/.talk/accounts.db            accounts, desktop app keys, invite codes (new)
~/.talk/users/<id>/            each other account: its own talk.db, clips/, cache/, pending-audio/
~/.talk/models/, ~/.talk/tts/  shared: the voice model and example-voice audio (not personal)
```

- **Isolation by construction.** Every query in `src/lib/db.ts` (about 60) and every file path (clips, uploads,
  cache) goes through one function that picks the current account's folder. A forgotten `WHERE user_id = ?` can't
  leak data, because another account's rows aren't in the file being read.
- **No rewrite of existing data.** A `user_id` column would mean rewriting every table and primary key in the
  owner's database (sessions, plans, observations…). The folder layout needs no change to it at all.
- **Fits SQLite.** One small file per person, no lock contention between users, and per-user backup, export or
  deletion is a folder copy or removal.
- Trade-off: queries across all users (admin totals) need to open each file. Fine at this size; if Talk moves to
  Postgres, `db.ts` is still the only file to change.

### Who is asking

`src/lib/user-context.ts` decides whose data a piece of server code works on, first match wins:

1. An explicit account: API requests authenticated by a desktop key, background work (`after()` jobs carry the
   account that started them), tests.
2. The signed-in user of the current request, from the session cookie (pages, server actions, API calls from the
   browser). It is read through Next's request store, which is Next internals; the unit tests and the rule below
   guard against it changing.
3. Single-user mode: the owner, as today.

In multi-user mode nothing falls back to the owner: no signed-in user means an error, never someone else's data.

### Sign-in

- Email and password per account. Passwords are hashed with scrypt (random salt per password).
- The session cookie names the account and an expiry, signed with HMAC (`TALK_SESSION_SECRET`): HttpOnly,
  SameSite=Lax, Secure over HTTPS, 30 days. No session table.
- Your current cookie keeps working: cookies from before accounts belong to the owner.
- Single-user mode accepts only the owner's cookies, so if accounts are ever switched off, a member's cookie can't
  open your data.
- Wrong passwords: at most 5 per address per 10 minutes (as today). An unknown email takes as long as a wrong
  password.

### Sign-up (closed by default)

`TALK_SIGNUP` in `.env.local`:

| Value | Who can make an account |
| --- | --- |
| unset (default) | Nobody. The sign-up page says Talk isn't taking new accounts. |
| `invite` | Someone with a one-time invite link, made on the Connect page ("Invite someone"). |
| `open` | Anyone. |

At most 5 sign-ups per address per hour.

### Connecting the desktop app: sign in, no key to copy

- The app's first screen has one button, **Sign in with Talk**. It opens `/desktop/connect` in the browser (sign in
  there if needed), the user taps **Connect**, and the browser is sent back to the app on the same computer
  (`http://127.0.0.1:<random port>/callback`) with a one-time code. The app checks a random state value, swaps the
  code for its own key (`POST /api/desktop/exchange`) and shows "You're connected" in the browser tab.
- Codes last 2 minutes, work once, and are kept only in server memory (hashed). The key never appears in a URL.
- Fallbacks in the app: **Sign in here instead** (email and password, `POST /api/desktop/signin`, same 5-tries limit
  as the web) and **Use a key** (the per-account key from the Connect page).
- In single-user mode the same flows work for the owner and hand the app the server's `TALK_API_TOKEN`.
- Tested end to end on the test server: browser sign-in, then Connect, gives the app a key that opens the owner's
  recordings; password sign-in works and a wrong password is refused; cancel works; a made-up code is refused.

### Desktop app keys

- Each account makes its own keys on the Connect page (Connection details → Make a key). The key is shown once;
  only its hash is stored. Each can be removed, and shows when it was last used.
- `TALK_API_TOKEN` keeps working and maps to the owner, so your installed desktop app needs no change. Once you've
  put a new per-account key in it, you can remove `TALK_API_TOKEN`.

### Cost tracking

Usage events are written to the current account's own database, so spending is per user automatically (`/lab`
shows the signed-in account's).

## What was tested

- Unit tests (`test/unit/accounts.test.ts`, 15 tests): account B can't read account A's recordings, clips, plans,
  preferences or spending; the owner's data stays the owner's after the migration; the account follows into later
  async work; no signed-in user is an error, not the owner; forged and other accounts' cookies are rejected;
  desktop keys reach only their own account and can't be removed by another; invites work once; the migration
  refuses bad input, backs up, is safe to run twice; rollback turns accounts off without touching data.
- End to end on a copy of the test data (production build, port 3101): owner signs in by email and sees their
  recordings; makes a desktop key and an invite link; a new person signs up with the invite and gets an empty Talk;
  they can't open the owner's recording (page or API); owner key → 200, member key → 404, old server key → 200,
  no key or a made-up key → 401; a used invite no longer works.
- Single-user mode on the new code (no `accounts.db`): password sign-in, Today and the old desktop key work as
  before.

## Deploying (when you say go)

Run on the server, in `/home/hermes-admin/projects/talk`:

```bash
# 1. Code: merge the branch into the live one and build (still single-user: nothing changes yet).
git fetch origin && git checkout phase-1-web-practice && git merge --no-ff origin/multi-user
npm test && npx next build && sudo systemctl restart talk

# 2. A session secret, so sessions don't depend on the old password (keeps working if you later drop TALK_PASSWORD).
#    Add to .env.local (by hand):  TALK_SESSION_SECRET=<output of: openssl rand -base64 32>
#    Optional:                     TALK_SIGNUP=invite
sudo systemctl restart talk        # changing the secret signs you out once

# 3. Switch accounts on: backs up talk.db, then adds accounts.db with you as the owner.
TALK_OWNER_PASSWORD='your new password' node scripts/migrate-multi-user.mjs --data-dir ~/.talk --owner-email you@example.com
sudo systemctl restart talk
```

Then sign in at https://talk.estifanos.dev/login with that email and password. Running step 3 again does nothing.

## Rolling back

- **Accounts off, keep the code:** `node scripts/migrate-multi-user.mjs --data-dir ~/.talk --rollback`, then
  `sudo systemctl restart talk`. `accounts.db` is renamed aside (not deleted); members' folders under
  `~/.talk/users/` are untouched; sign-in is the single password again and only the owner's cookies work.
- **Code back too:** `git checkout <commit before the merge> && npx next build && sudo systemctl restart talk`.
  Your data was never rewritten, so the old code reads it as before.
- **Database:** the migration's backup is in `~/.talk/backups/talk-before-multi-user-<time>.db` (a full copy of
  `talk.db` at that moment). The migration doesn't write to `talk.db`, so it's only needed if something else goes
  wrong.

## Not done yet

- Password reset and email verification (needs an email provider): for now the owner can't reset a member's
  password from the app.
- Deleting an account from the app (removing its folder and accounts row is a manual step).
- The desktop app's settings still say "key" generically; it works with either kind of key.
- An admin view across accounts (who signed up, total spend).
