# Talk infrastructure

Everything needed to run Talk's production stack and its staging copy on one Linux server with Docker and Caddy.
The same files rebuild the stack on a new server (see "New server" below).

| File | What it is |
| --- | --- |
| `compose.yml` | Production stack, Compose project `talk`: postgres, garage, migrate, web, worker, plus backup jobs (profile `ops`) |
| `compose.staging.yml` | Staging overrides, Compose project `talk-staging`: own env file, volumes, ports, smaller limits |
| `postgres/` | PostgreSQL 18 image with pgBackRest (built by CI as `ghcr.io/estifanos-neway/talk-postgres:main`) |
| `garage/garage.toml` | Garage (S3-compatible store for audio) |
| `backup/` | restic script and the Backblaze bucket tool |
| `bin/` | `install-server`, `garage-init`, `talk-backup`, `talk-health`, `talk-deploy`, `talk-prune`, `talk-release-check`, `talk-restore-test` |
| `systemd/` | Timers: health every minute, file backup 02:30 UTC, database backup 02:00 UTC |
| `caddy/` | Site files copied into `/etc/caddy/talk/` (the main Caddyfile imports them) |
| `server-secrets.sh` | Installs `talk-secret` (write-only key helper) |

The live checkout is `/srv/talk/repo`; the systemd units point at `/srv/talk/repo/infra`. A production `talk-deploy <commit>` moves it to that commit before anything else (and back if the deploy is refused or rolled back), so the compose files, timers and live check always match what is live.

## Commands

```bash
P="sudo docker compose -p talk -f /srv/talk/repo/infra/compose.yml"
S="sudo docker compose -p talk-staging -f /srv/talk/repo/infra/compose.yml -f /srv/talk/repo/infra/compose.staging.yml"

$P pull && $P up -d                # deploy production
$P ps; $P logs --tail 100 web      # look
$S up -d && $S stop                # staging: start for a test, stop afterwards
sudo /srv/talk/repo/infra/bin/talk-backup files      # file backup now
sudo /srv/talk/repo/infra/bin/talk-backup db full    # database backup now
cat /var/lib/talk/health.json                   # last health check
```

### Deploying with automatic rollback

```bash
sudo /srv/talk/repo/infra/bin/talk-deploy <commit>            # production
sudo /srv/talk/repo/infra/bin/talk-deploy <commit> --staging  # staging
```

It checks that CI built `talk:sha-<commit>`, refuses a new migration that drops, rewrites or deletes data (exit 3),
takes a database backup (production), runs the migration, switches web and worker, and watches health for two
minutes (web healthy, worker up, `/api/health` 200). If that fails, the previous image goes back on and is checked the
same way (exit 1; exit 2 if the rollback is unhealthy too). The database is not restored automatically: migrations only
add, and restoring over live data is an ask-first step. The live tag is kept in `/var/lib/talk/image-<project>.env`,
every run is a line in `/var/lib/talk/deploys.log`. The server agent's `talk-ops deploy` (TAL-15) is meant to call it.

**Rehearsal and live check.** Before production is touched, the same image goes on staging (started for it, stopped
after) and the live check runs there: `scripts/live-check.mjs`, inside the web container, sends one 18-second recording
as a permanent test learner and needs feedback within 150 seconds, with the words it said in the transcript. A failure
stops the deploy with exit 5 and production is not touched. After the production switch the same check runs on the
live site; if it fails, the deploy rolls back (exit 1). A version that was live before (a rollback) skips the rehearsal.
Each check costs a few cents of real speech and AI. The script's gate is tested in `test/unit/talk-deploy.test.ts`.

Set-up, once per site (until then the check is skipped and the deploy log says so): make the test learner and save its
key. The key goes straight from the container into the env file and is never shown.

```bash
cd /srv/talk/repo
sudo docker compose -p talk -f infra/compose.yml exec -T web node scripts/live-check-account.mjs \
  | sudo talk-secret set TALK_LIVE_CHECK_KEY
sudo docker compose -p talk-staging -f infra/compose.yml -f infra/compose.staging.yml up -d
sudo docker compose -p talk-staging -f infra/compose.yml -f infra/compose.staging.yml exec -T web node scripts/live-check-account.mjs \
  | sudo talk-secret set TALK_LIVE_CHECK_KEY --file staging
sudo docker compose -p talk-staging -f infra/compose.yml -f infra/compose.staging.yml stop
```

The containers read the key when they start, so it takes effect from the next deploy.

### The nightly check with the real services

`infra/bin/talk-nightly` (timer `talk-nightly.timer`, 03:30 UTC) starts staging on the live version and checks what
stand-ins can't: real speech scoring and AI feedback (the live check, with the words said in the transcript), that
payments in Stripe's test mode (`scripts/stripe-check.mjs`: the test learner pays for Pro with the test card, a full
refund ends Pro, everything is removed after; skipped while staging has no `STRIPE_SECRET_KEY`, refuses a live key), that
Google accepts staging's and production's sign-in keys (`scripts/google-keys-check.mjs`: a token request with a
made-up code, nobody signs in), and it clears staging's test accounts older than a day (`scripts/staging-clean.mjs`,
refuses anywhere but staging). Staging is stopped again. The last run is `/var/lib/talk/nightly.json`, each run a line in
`/var/lib/talk/nightly.log`; a failure goes to Slack once with `talk-say needs-you`. About $2 a month. A real sign-up email (`scripts/email-check.mjs`): a fresh account signs up on staging at the test inbox
(Resend's receiving address), the verification email must arrive and its link verify the account, which is then
deleted; skipped until staging has `RESEND_INBOX_KEY` (a Resend key that can read received mail) and
`RESEND_INBOX_DOMAIN` (the `<id>.resend.app` domain). Staging's Stripe test key: `printf '%s' "sk_test_..." | sudo talk-secret set
STRIPE_SECRET_KEY --file staging`. Tested with stand-ins in `test/unit/talk-nightly.test.ts`.

Rollback drill (staging, 2026-11-29): `docker tag ghcr.io/estifanos-neway/talk-admin:main
ghcr.io/estifanos-neway/talk:drill-broken`, then `talk-deploy drill-broken --staging --no-pull`: web came up unhealthy,
the script put `sha-6be951e` back and staging was healthy again 13 s later (exit 1).

Never on the server: `docker compose config` without `--quiet` (it prints the env file), `down -v`,
`docker volume rm`, any prune. Deleting data waits for Estifanos.

## Ports (all on 127.0.0.1)

| | Production | Staging |
| --- | --- | --- |
| web | 3010 | 3400 |
| admin dashboard | 3310 | – |
| postgres | 5442 | 5443 |
| garage S3 / admin | 3900 / 3903 | 3910 / 3913 |

`talk.estifanos.dev` proxies to web on 3010 (`infra/caddy/talk.caddy`) and `admin.talk.estifanos.dev` to 3310
(`infra/caddy/admin.caddy`) since the switch (TAL-18); the old app (systemd `talk`, 3000) and old dashboard (`talk-admin`,
3300) are stopped and disabled, their data left in `~/.talk`. The old data was copied in with
`scripts/move-sqlite-to-postgres.mjs` and `scripts/move-audio-to-store.mjs`. `staging.talk.estifanos.dev` proxies to 3400 and
shows "Staging is stopped" when it is down.

## Memory budget

The server has 7.8 GB and 4 GB swap, shared with another project. The Talk stack must fit in about 3 GB and leave at
least 1 GB available to the server. Limits are hard (`mem_limit`), so a runaway container is killed, not the server.

| Service | Limit | Notes |
| --- | --- | --- |
| postgres | 768 MB | shared_buffers 192 MB, 50 connections |
| garage | 256 MB | |
| web | 1 GB | Next.js |
| worker | 1 GB | three analyses at a time: about 120 MB plus about 175 MB per running try (measured 2026-12-05) |
| admin | 256 MB | admin dashboard, read-only |
| **Steady total** | **3.25 GB** | |
| migrate | 256 MB | runs once per deploy, then exits |
| pgbackrest / restic | 256 / 384 MB | nightly, a few minutes |
| staging (when started) | 1.8 GB | postgres 384, garage 128, web 512, worker 768 |

`talk-health` fails when available memory drops under 1 GB. Measured on 2026-11-29 with postgres and garage up and the
old app running: 3.8 GB available.

## Disk

Every deploy pulls a new ~2 GB image and nothing removed the old ones: 30 deploys filled the 100 GB disk on
2026-12-03. `talk-prune` now runs after each deploy and daily (`talk-prune.timer`, 03:30): it keeps the Talk images in
use plus the two newest others (for a rollback), and removes build cache and dangling layers; other images (restic for backups) stay.
It never touches volumes. `talk-health` reports the disk from 80 percent (`TALK_MAX_DISK_PCT`), which talk-watch posts
in #talk-alerts. `install-server` also caps the journal (`logs/journald-size.conf`) and rotates syslog at 200 MB, so a
crash-looping service cannot fill the disk with logs.

## Secrets

`/etc/talk/talk.env` (production) and `/etc/talk/staging.env`, mode 600, root only. Threads never read them; they add
keys with `printf '%s' "$V" | sudo talk-secret set NAME [--file staging]`. Names used by the stack:

- Database: `POSTGRES_PASSWORD`, `DATABASE_URL` (`postgres://talk:...@postgres:5432/talk`)
- Store: `GARAGE_RPC_SECRET`, `GARAGE_ADMIN_TOKEN`, `GARAGE_METRICS_TOKEN`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`,
  `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (made by `bin/garage-init`)
- Backups: `B2_KEY_ID`, `B2_APPLICATION_KEY`, `B2_BUCKET`, `B2_S3_ENDPOINT`, `B2_S3_REGION`, `RESTIC_PASSWORD`,
  `PGBACKREST_CIPHER_PASS`. Estifanos keeps a copy of the two passwords off the server (TAL-43).
- Image pulls: `GHCR_TOKEN`

`/etc/talk/admin.env` holds the admin dashboard's own settings, and nothing of the site's: `TALK_ADMIN_PASSWORD`,
`ADMIN_DATABASE_URL` (`postgres://talk_admin:...@postgres:5432/talk`, a read-only login: see `admin/README.md`) and
optionally `TALK_OWNER_EMAIL`, `TALK_MONTHLY_BUDGET`. Add with `--file admin`.

`/etc/talk/agent.env` belongs to the server agent (`talk-agent` user, TAL-15).

## Backups

Off the server, to Backblaze B2 bucket `talk-backups-bb1574d6` (region eu-central-003, encrypted at rest by B2 and by
each tool).

- **Database**: pgBackRest, path `/pgbackrest`. WAL is archived continuously (at most 5 minutes behind), a full backup
  every Sunday and a differential every other night, 4 fulls kept.
- **Files**: restic, path `/restic`. The Garage store (data plus a fresh metadata snapshot) and, until the switch, the
  old app's `~/.talk`. 14 daily, 8 weekly, 6 monthly kept.

**Why the key's delete right does not matter.** The bucket has Object Lock, and its default retention is set to
compliance mode for 30 days (`b2-admin lock 30`), so every file is locked the moment it is written. Nobody, including
the account owner, can delete or overwrite a locked version before it expires. When pgBackRest or restic prune, B2
only hides the file; the locked version stays and can be restored. A lifecycle rule removes hidden versions 31 days
after hiding, which is after their lock has run out. Check with:

```bash
sudo docker compose -p talk -f /srv/talk/repo/infra/compose.yml run --rm b2-admin info
sudo docker compose -p talk -f /srv/talk/repo/infra/compose.yml run --rm b2-admin check restic/
```

## Restore

Database: `sudo /srv/talk/repo/infra/bin/talk-restore-test` restores the latest backup from Backblaze into the scratch
volume `talk_restore-test`, starts it on port 5499 inside a throwaway container, and compares every table's row count
with production. A table passes when its count is within max(10 rows, 5%) of production's (production keeps changing
after the backup, e.g. the deploy's live check); a missing table or an empty restore of a non-empty table fails.
`talk-restore-test.timer` runs it every Sunday at 04:30 UTC once database backups are on. First passed on 2026-11-29. A real restore uses the same `pgbackrest restore` with the
production volume, with web and worker stopped.

Files: `$P run --rm restic restore latest --target /tmp/restore --include /data/garage-data` (inside the container),
or mount a scratch volume at the target.

## New server

1. Install Docker and Caddy; add `import /etc/caddy/talk/*.caddy` to the Caddyfile.
2. `sudo git clone https://github.com/estifanos-neway/talk /srv/talk/repo`
3. `sudo bash /srv/talk/repo/infra/server-secrets.sh`, then place the keys (the owner's password manager has the backup
   passwords).
4. Log in to GHCR, start postgres and garage, `sudo /srv/talk/repo/infra/bin/garage-init talk`.
5. Restore the database with pgBackRest and the store with restic, then `$P up -d`.
6. `sudo /srv/talk/repo/infra/bin/install-server --with-db-backups`, then point DNS with `talk-dns`.

## Release check

`sudo talk-release-check` prints one read-only report for a release review: the live version against main's newest
commit, containers, the last deploys, nightly check, backups and restore drill, the public pages and certificate, one
live check on production (a few cents of speech and AI; `--no-live` skips it), Google's sign-in keys, Stripe (test or
live mode), the server agent and Slack bridge, memory and disk, counts from the database and the most frequent errors
in the web and worker logs. It reads no key and prints no learner's words (counts only, email addresses masked). Lines
starting with `!!` need a look; exit 1 when there are any. `install-server` installs it in `/usr/local/sbin`, and
`.claude/settings.json` allows it, so a thread runs it with no permission prompt.
