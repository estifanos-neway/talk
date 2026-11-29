#!/bin/sh
# restic for Talk's files, run inside the `restic` Compose service (env from /etc/talk/talk.env).
#   restic.sh backup      snapshot the Garage store (+ old ~/.talk if mounted), then apply the keep policy
#   restic.sh <anything>  passed to restic (snapshots, check, restore ...)
# Prints no key. The B2 bucket locks every new file for 30 days, so nothing written here can be
# destroyed before then, even with this key.
set -eu
export AWS_ACCESS_KEY_ID="$B2_KEY_ID"
export AWS_SECRET_ACCESS_KEY="$B2_APPLICATION_KEY"
export AWS_DEFAULT_REGION="${B2_S3_REGION}"
export RESTIC_REPOSITORY="s3:https://${B2_S3_ENDPOINT}/${B2_BUCKET}/${RESTIC_REPO_PATH:-restic}"
: "${RESTIC_PASSWORD:?RESTIC_PASSWORD missing}"

if ! restic cat config >/dev/null 2>&1; then
  echo "No restic repository yet at ${RESTIC_REPO_PATH:-restic}; creating it."
  restic init
fi

if [ "${1:-}" = "backup" ]; then
  paths="/data/garage-meta /data/garage-data"
  if [ -n "$(ls -A /data/old-talk 2>/dev/null)" ]; then paths="$paths /data/old-talk"; fi
  # shellcheck disable=SC2086
  restic backup --tag nightly --exclude '/data/garage-meta/db.sqlite*' --exclude '/data/old-talk/cache' $paths
  restic forget --tag nightly --keep-daily 14 --keep-weekly 8 --keep-monthly 6 --prune --max-unused 10%
  exit 0
fi
exec restic "$@"
