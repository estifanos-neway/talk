# Talk admin dashboard

A separate Next.js app from the main site. It has its own process, port, address, image and sign-in, and it shares no
code with the site. It reads Talk's PostgreSQL database **read-only** (a login that can only read, and every connection
set to read-only on top), so it can never change anyone's data, and the site doesn't know it exists.

## Run locally

```bash
cd admin
npm install
ADMIN_ALLOW_OPEN=1 ADMIN_DATABASE_URL=postgres://talk:talk@127.0.0.1:5432/talk npm run dev   # http://127.0.0.1:3300
npm test && npm run lint && npm run build     # DATABASE_URL set: also runs the database tests in a scratch database
```

## Settings

| Variable | What it does |
| --- | --- |
| `TALK_ADMIN_PASSWORD` | The admin password. Required: without it every page is locked. |
| `ADMIN_DATABASE_URL` | Talk's database, with the read-only `talk_admin` login (below). Falls back to `DATABASE_URL`. |
| `TALK_ADMIN_SECRET` | Optional key for signing the admin cookie. Defaults to one derived from the password, so changing the password signs you out. |
| `TALK_OWNER_EMAIL` | Optional: Estifanos's account email, marked "owner" in the lists (the built-in `owner` user always is). |
| `TALK_SERVER_STATE_DIR` | Where the server's minutely health check and backups leave their results. Default `/var/lib/talk`; the container mounts it read-only at `/state`. |
| `TALK_SITE_URL` | The site's address, for the "site answers" check. Optional. |
| `TALK_SITE_ENV_FILE` | Optional file of the site's setting names, so the Server page can show which are present (never values). The container doesn't get the site's keys. |
| `TALK_DATA_DIR` | Optional: a data folder to measure on the Server page. Data lives in PostgreSQL and the S3 store now. |
| `TALK_TIME_ZONE` | Time zone for days and hours. Default `Africa/Addis_Ababa`. |
| `TALK_MONTHLY_BUDGET` | Optional monthly spend in dollars; Home warns when the forecast passes it. |
| `ADMIN_ALLOW_OPEN=1` | Runs without sign-in. Local testing only; never on the server. |

## What it reads

Everyone in the `user` table: accounts, guests (people without an account yet, marked "no account yet") and the built-in
`owner` user that holds the data from before accounts. For each: recordings, practice, path, paid calls, desktop keys,
sign-ins (`sign_in_events`, kept 30 days), signed-in browsers (`auth_session`) and the background worker's jobs
(`analysis_jobs`: queued, started and finished times, and the technical error behind a failure). Paid calls of deleted
accounts still count in spending, as "Deleted accounts". A table the site hasn't created yet reads as empty.

The queries live in `src/lib/dash/db.ts` and name the site's tables directly. `test/db.test.ts` builds a database from
the site's own migrations (`../drizzle`) and reads it, so a change to the site's tables that breaks the dashboard fails
CI.

## The read-only login

Once, on the server (the switch, TAL-18), make a login that can only read and save its address:

```bash
P=$(openssl rand -hex 24)
sudo docker compose -p talk -f /srv/talk/repo/infra/compose.yml exec -T postgres \
  psql -U talk -d talk -c "CREATE ROLE talk_admin LOGIN PASSWORD '$P'; GRANT pg_read_all_data TO talk_admin;"
printf '%s' "postgres://talk_admin:$P@postgres:5432/talk" | sudo talk-secret set ADMIN_DATABASE_URL --file admin
unset P
```

`pg_read_all_data` covers tables added later too. The dashboard also sets `default_transaction_read_only` on every
connection, so a write fails even if it is pointed at a stronger login.

## How it is locked

1. **Its own address and port.** It listens on `127.0.0.1:3310` (the container) or `3300` (local), so it is only reachable through Caddy, on its own
   subdomain (for example `admin.talk.estifanos.dev`). The site's address has no `/admin` route at all.
2. **Its own sign-in.** `src/proxy.ts` sends every request without the admin cookie to `/login`, and every page checks
   the cookie again on the server before reading data. Five wrong passwords lock an address out for 15 minutes.
   The cookie is HttpOnly, SameSite=Strict, Secure over HTTPS, and lasts 12 hours.
3. **Optional extra lock in Caddy:** allow only your IP addresses, or add basic auth in front. See
   `deploy/Caddyfile.snippet`.
4. Pages send `noindex`, `X-Frame-Options: DENY` and `Referrer-Policy: no-referrer`.

## Deploy

The image `ghcr.io/estifanos-neway/talk-admin:main` is built by GitHub Actions on every merge (`.github/workflows/image.yml`)
and runs as the `admin` service of the production stack (`infra/compose.yml`), on `127.0.0.1:3310`, with
`/etc/talk/admin.env` for its settings and `/var/lib/talk` mounted read-only. Caddy serves it at
`admin.talk.estifanos.dev` (`infra/caddy/admin.caddy`).

```bash
sudo docker compose -p talk -f /srv/talk/repo/infra/compose.yml pull admin
sudo docker compose -p talk -f /srv/talk/repo/infra/compose.yml up -d admin
```

Until the switch (TAL-18) the old dashboard (systemd `talk-admin` on 3300, reading `~/.talk`) keeps serving the address;
`deploy/` holds its files and goes away after the switch.

## Code

- `src/lib/dash/`: the database queries (`db.ts`), grouping rows per person (`data.ts`), the date filter (`range.ts`), all numbers (`metrics.ts`) and
  the list of things the app doesn't record yet (`not-connected.ts`). Pure functions, tested in `test/`.
- `src/lib/auth.ts`, `src/proxy.ts`, `src/app/api/login`, `src/app/api/logout`, `src/app/login`: the sign-in.
- `src/components/dash/`: the shell (date filter, tabs), the chart and the building blocks.
- `src/app/`: one folder per tab.
