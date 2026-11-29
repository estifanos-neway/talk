# Talk admin dashboard

A separate Next.js app from the main site. It has its own process, port, address and sign-in, and it shares no code
with the site. It reads Talk's SQLite files **read-only** (`accounts.db` and each account's `talk.db`), so it can never
change anyone's data, and the site doesn't know it exists. Closing it to the public doesn't touch the site.

## Run locally

```bash
cd admin
npm install
ADMIN_ALLOW_OPEN=1 TALK_DATA_DIR=~/.talk-test npm run dev   # http://127.0.0.1:3300, no sign-in (local only)
npm test && npm run lint && npm run build
```

## Settings

| Variable | What it does |
| --- | --- |
| `TALK_ADMIN_PASSWORD` | The admin password. Required: without it every page is locked. Different from the site's `TALK_PASSWORD`. |
| `TALK_ADMIN_SECRET` | Optional key for signing the admin cookie. Defaults to one derived from the password, so changing the password signs you out. |
| `TALK_DATA_DIR` | The site's data folder. Default `~/.talk`, the same default as the site. |
| `TALK_SITE_URL` | The site's address, for the "Open Talk" link and the "site answers" health check. Optional. |
| `TALK_SITE_ENV_FILE` | Path to the site's `.env.local`, so the Server page can show which settings the site has (present or missing only, never values). Optional. |
| `TALK_TIME_ZONE` | Time zone for days and hours. Default `Africa/Addis_Ababa`. |
| `TALK_MONTHLY_BUDGET` | Optional monthly spend in dollars; Home warns when the forecast passes it. |
| `ADMIN_ALLOW_OPEN=1` | Runs without sign-in. Local testing only; never on the server. |

## How it is locked

1. **Its own address and port.** It listens on `127.0.0.1:3300`, so it is only reachable through Caddy, on its own
   subdomain (for example `admin.talk.estifanos.dev`). The site's address has no `/admin` route at all.
2. **Its own sign-in.** `src/proxy.ts` sends every request without the admin cookie to `/login`, and every page checks
   the cookie again on the server before reading data. Five wrong passwords lock an address out for 15 minutes.
   The cookie is HttpOnly, SameSite=Strict, Secure over HTTPS, and lasts 12 hours.
3. **Optional extra lock in Caddy:** allow only your IP addresses, or add basic auth in front. See
   `deploy/Caddyfile.snippet`.
4. Pages send `noindex`, `X-Frame-Options: DENY` and `Referrer-Policy: no-referrer`.

## Deploy (on the VPS)

```bash
cd ~/talk/admin && npm ci && npx next build
sudo cp deploy/talk-admin.service /etc/systemd/system/   # edit User, paths and the password file first
sudo systemctl daemon-reload && sudo systemctl enable --now talk-admin
# Add the block from deploy/Caddyfile.snippet to /etc/caddy/Caddyfile, point the subdomain's DNS at the server, then:
sudo systemctl reload caddy
```

After code changes: `cd ~/talk/admin && npx next build && sudo systemctl restart talk-admin`. The site's own deploy
(`npx next build && sudo systemctl restart talk` at the repo root) doesn't build or restart the dashboard.

## Code

- `src/lib/dash/`: reading the databases (`data.ts`), the date filter (`range.ts`), all numbers (`metrics.ts`) and
  the list of things the app doesn't record yet (`not-connected.ts`). Pure functions, tested in `test/`.
- `src/lib/auth.ts`, `src/proxy.ts`, `src/app/api/login`, `src/app/api/logout`, `src/app/login`: the sign-in.
- `src/components/dash/`: the shell (date filter, tabs), the chart and the building blocks.
- `src/app/`: one folder per tab.
