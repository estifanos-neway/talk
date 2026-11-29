#!/usr/bin/env bash
# One-time (and safe to re-run) setup of a fresh Garage node for Talk:
# assigns the node a role, creates the app's access key from S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY, creates the
# bucket S3_BUCKET, gives the key read/write on it, and lets browsers fetch signed links (CORS GET from any origin;
# links only work with a valid signature, so this exposes nothing).
#
# Usage: infra/garage/init.sh [container]   (default container: the `garage` service of the compose project)
# Needs: S3_ACCESS_KEY_ID (GK + 24 hex), S3_SECRET_ACCESS_KEY (64 hex), S3_BUCKET; optional GARAGE_CAPACITY (default 20G).
set -euo pipefail

: "${S3_ACCESS_KEY_ID:?set S3_ACCESS_KEY_ID}" "${S3_SECRET_ACCESS_KEY:?set S3_SECRET_ACCESS_KEY}" "${S3_BUCKET:?set S3_BUCKET}"
CONTAINER="${1:-}"
if [ -n "$CONTAINER" ]; then g() { docker exec -e RUST_LOG=warn "$CONTAINER" /garage "$@"; }
else g() { docker compose exec -T -e RUST_LOG=warn garage /garage "$@"; }
fi

for i in $(seq 1 30); do g status >/dev/null 2>&1 && break; sleep 1; done

NODE_ID=$(g node id -q | cut -d@ -f1)
if g layout show 2>/dev/null | grep -q "${NODE_ID:0:16}.*dc1"; then
  echo "Layout already has this node."
else
  g layout assign -z dc1 -c "${GARAGE_CAPACITY:-20G}" "$NODE_ID"
  VERSION=$(( $(g layout show | sed -n 's/.*Current cluster layout version: \([0-9]*\).*/\1/p') + 1 ))
  g layout apply --version "$VERSION"
fi

if g key info "$S3_ACCESS_KEY_ID" >/dev/null 2>&1; then
  echo "Key already exists."
else
  g key import --yes -n talk-app "$S3_ACCESS_KEY_ID" "$S3_SECRET_ACCESS_KEY" >/dev/null
fi

if g bucket info "$S3_BUCKET" >/dev/null 2>&1; then
  echo "Bucket already exists."
else
  g bucket create "$S3_BUCKET"
fi
g bucket allow --read --write --owner "$S3_BUCKET" --key "$S3_ACCESS_KEY_ID" >/dev/null

# CORS for signed playback links (the waveform view fetches audio, which needs CORS after a redirect).
# Needs S3_ENDPOINT reachable from where this runs (e.g. http://127.0.0.1:3900) and node with the repo's packages.
if [ -n "${S3_ENDPOINT:-}" ]; then
  node "$(dirname "$0")/../../scripts/storage-cors.mjs"
else
  echo "S3_ENDPOINT not set: skipped CORS. Run scripts/storage-cors.mjs later for browser links."
fi
echo "Garage ready: bucket $S3_BUCKET."
