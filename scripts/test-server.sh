#!/usr/bin/env bash
# Builds and starts an isolated test server on :3100: test data (~/.talk-test), cached analysis, no sign-in,
# and its own build folder so the live site (.next, port 3000) is never affected.
set -euo pipefail
cd "$(dirname "$0")/.."
P=$(ss -ltnp 2>/dev/null | grep ':3100 ' | grep -o 'pid=[0-9]*' | cut -d= -f2 || true)
[ -n "$P" ] && kill "$P" && sleep 1
# LIKE_LIVE=1: sign-in on and a fresh copy of the real data (~/.talk), to catch issues only real data or auth show.
if [ "${LIKE_LIVE:-}" = "1" ]; then
  rm -rf "$HOME/.talk-test-real" && mkdir -p "$HOME/.talk-test-real" && cp "$HOME/.talk/talk.db" "$HOME/.talk-test-real/" && for f in talk.db-wal talk.db-shm; do [ -f "$HOME/.talk/$f" ] && cp "$HOME/.talk/$f" "$HOME/.talk-test-real/"; done; true
  export NEXT_DIST_DIR=.next-test TALK_DATA_DIR="$HOME/.talk-test-real" NODE_ENV=production
else
  export NEXT_DIST_DIR=.next-test TALK_PASSWORD= TALK_ALLOW_OPEN=1 TALK_DATA_DIR="$HOME/.talk-test" ANALYSIS_CACHE=1 NODE_ENV=production
fi
npx next build > /tmp/talk-test-build.log 2>&1 || { tail -30 /tmp/talk-test-build.log; exit 1; }
nohup npx next start -H 127.0.0.1 -p 3100 > /tmp/talk-test-server.log 2>&1 &
for _ in $(seq 1 30); do curl -s -o /dev/null --max-time 3 http://127.0.0.1:3100/login && { echo "test server ready on :3100"; exit 0; }; sleep 1; done
echo "test server didn't start"; tail -20 /tmp/talk-test-server.log; exit 1
