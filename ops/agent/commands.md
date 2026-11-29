# talk-ops: the agent's one door to the server

`/usr/local/sbin/talk-ops` is root-owned and is the only thing `talk-agent` may run with sudo. This file is the
contract for it. Thread D builds the words that touch the stack it is building; thread K builds the rest and checks
every word against this list. The settings file, the hook and this file must name the same words
(`tests/test_guard.py` checks).

## Rules for every word

- Unknown words and unknown options are refused. Every argument is checked against a fixed pattern: service names from
  a fixed list, ids as digits or UUIDs, commit ids as hex, durations like `15m`. Nothing from the arguments is ever
  passed to a shell.
- Every call writes one line to the journal as root (`talk-ops`: who, word, arguments, exit code), separately from the
  agent's own audit log.
- It loads keys itself from `/etc/talk/*.env` and never prints one. Output passes through a filter that masks
  anything shaped like a key.
- Text that came from outside (log lines, error messages, names) is printed between two lines carrying a random
  marker, so the agent can tell data from the tool's own words.
- It only ever acts on the Compose projects `talk` and `talk-staging` and on files under `/etc/caddy/talk`. Nothing
  of the other project, never the shared `Caddyfile`.
- No word deletes a volume, a database, a backup or anything in the backup bucket, except the ask-first words below.
- Exit codes: 0 done, 1 failed, 2 refused (bad word or argument), 3 needs the owner's yes, 4 the approval is missing,
  expired, used or does not match.

## Level 1: free

| Word | What it does |
| :- | :- |
| `status` | Containers and their health, CPU, memory, swap, disk, queue depth and oldest job, certificate days left, last deploy, last backup, whether an incident is open, the job holding the lock |
| `health` | The same checks the one-minute timer runs. Exit 0 healthy, 1 not, with the failing check named |
| `logs <service> [--since 15m] [--lines 200] [--grep TEXT]` | Logs of `web`, `worker`, `db`, `storage`, `caddy` (Talk's sites only), `agent`, `bridge`. At most 500 lines |
| `report <name> [--hours N]` | A fixed read-only query: `counts`, `errors`, `queue`, `stuck`, `spend`, `signups`, `waits`, `abuse`. Ids, never email addresses, never transcript text |
| `recording <id>` | One recording's path through analysis: times, steps, error. With `--with-transcript --reason "..."` also the transcript; that form is level 2 and the reason is logged |
| `backup-status` | Time, size and check result of the last database and file backups; age of the last restore drill |
| `deploys` | The last 20 deploys: commit, time, result |
| `drift` | Differences between the repository and the server: Compose files, Caddy site files, `ops/agent/` against `/etc/talk-agent` and `/usr/local/sbin` |
| `updates` | Pending security updates, whether a reboot is wanted, image versions behind |
| `audit-tail [N]` | The last N lines of the agent's audit log (default 50, at most 500) |
| `summary-data` | Everything the morning summary needs, as JSON |

## Level 2: does, then tells

| Word | What it does |
| :- | :- |
| `deploy <commit>` | Checks the image for that commit exists and its checks passed. Fast-forwards the read-only checkout. Stops with exit 3 if a new migration drops, rewrites or deletes data. Otherwise: database snapshot, migrate, switch, health check for 2 minutes, and on failure roll back image and snapshot by itself. Deploying the commit already live does nothing and exits 0. Never builds on the server |
| `rollback` | Back to the previous image. Does not undo migrations; if the previous image cannot run on the current schema it exits 3 |
| `restart <service>` | Restarts `web`, `worker`, `storage` or `caddy-talk`. Not `db`: a database restart goes through `incident` reasoning and is allowed only as `restart db --stuck` when health shows it not answering |
| `retry <job id or stuck>` | Puts failed or stuck analysis jobs back on the queue |
| `cleanup` | Rotated logs older than 14 days, dangling images, build caches, the agent's work folder older than 7 days. Never `prune` with volumes |
| `backup-now` | Runs the nightly backup now |
| `restore-drill` | Restores the latest backup into a scratch database, compares counts with live, drops the scratch database |
| `security-updates` | Applies pending security updates. Never reboots, never touches Docker or PostgreSQL major versions |
| `staging <up or down>` | Starts or stops the `talk-staging` project |
| `caddy-reload` | Validates, then reloads Caddy. Refuses if a file outside `/etc/caddy/talk` changed |
| `pause <signups or analysis>`, `resume <signups or analysis>` | Flips the switch the app reads. Learners see an honest message |
| `suspend-user <id>`, `unsuspend-user <id>` | Blocks or unblocks sign-in and uploads for one account. Deletes nothing |

## Level 3: only after the owner's yes

The agent never types these. It runs `talk-ask --run "<word and arguments>" --why "..." --risk "..."`. The bridge
posts the request with Approve and Not now buttons. When the owner (matched by Slack user id) presses Approve, the
bridge writes an approval record and starts the agent again with `approved <id>`.

| Word | What it does |
| :- | :- |
| `approved <id>` | Reads the approval record, checks it is unused and under 60 minutes old, marks it used, and runs exactly the command recorded in it |
| `deploy-destructive <commit>` | `deploy`, allowing the migration that deletes or rewrites data. Takes a full backup first |
| `restore-live <backup time>` | Stops the app, takes a backup of the current state, restores the named backup over live, starts, checks health |
| `delete-user <id>` | Deletes one account's data, as the product's own deletion does |
| `delete-data <what>` | Deletes a named old volume, scratch database or retired data set |
| `major-upgrade <component>` | PostgreSQL major version or operating system release, with a backup first |
| `reboot` | Reboots the server |

Approval records live in `/var/lib/talk-bridge/approvals/`, owned by the bridge user. `talk-agent` cannot write
there, so the agent cannot approve itself. The record holds the exact command, who approved, and when.

## Not in talk-ops, on purpose

Deleting or shortening backups, anything in the backup bucket except adding, the audit log, the rule files, keys,
users, the firewall, SSH, DNS, the other project. There is no word for them, so there is nothing to approve.

## Built so far (2026-11-29)

`ops/agent/bin/talk-ops` has every word above. These answer "not built yet" (exit 1) until the app or a script
exists for them: `retry`, `pause`, `resume`, `suspend-user`, `unsuspend-user`, `recording --with-transcript`, and the
ask-first `restore-live`, `delete-user`, `delete-data`, `major-upgrade`. `deploy` and `deploy-destructive` call
`infra/bin/talk-deploy`; `backup-now` and `restore-drill` call `infra/bin/talk-backup` and `talk-restore-test`.
`tests/test_talk_ops.py` checks the refusals and the approval rules.
