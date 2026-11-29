---
name: backup
description: Server agent only (runs as talk-agent on the live server). Check last night's backups, run the weekly restore drill, and carry out a restore the owner approved. Started by talk-agent-run as "/backup".
---

# Backup

Outline for thread K to complete and rehearse. The limits are in `ops/agent/README.md`; this skill cannot widen them.

**Started by**: a timer each morning after the nightly backup (which is a plain script, not this agent), and weekly
for the drill. **Model**: Sonnet. **Level**: checking is free, backup-now and the drill are level 2, restoring over
live data is level 3.

## Every morning

1. `sudo talk-ops backup-status`. Good means: a database backup and a file backup from the last 26 hours, both
   verified, sizes within a factor of two of the day before.
2. If one is missing or failed: `sudo talk-ops backup-now`, then check again.
3. Still failing, or failed two nights running: `talk-say data-at-risk` with which backup, since when, and the error.
   This is one of the few messages that breaks quiet hours.
4. All good: say nothing. The summary carries the line.

## Every week: the restore drill

1. `sudo talk-ops restore-drill`. It restores the latest backup into a scratch database, compares counts with live
   and removes the scratch database.
2. Counts match: `talk-say note` with the backup's time, how long the restore took and the counts.
3. Counts differ or the restore fails: `talk-say data-at-risk`. A backup that does not restore is not a backup.

## A real restore

Only ever through an approval. Ask with
`talk-ask --run "restore-live <backup time>" --why ... --risk "everything after <time> is lost: about N recordings"`.
Before asking, find the newest backup from before the damage and say how much would be lost. After his yes, the
`approved` run does it; then check health and counts and report with `talk-say fixed`.

## Never

Delete, shorten, move or pause a backup. Change retention. Touch the bucket except through the backup scripts.
Restore over live data without the button. There is no command for the first three, and no reason is good enough.

## Done when

Last night's backups are verified, or the owner knows exactly which one is not and why.
