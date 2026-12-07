#!/usr/bin/env bash
# Makes a learner on the test stack from this machine and prints the address that signs the phone app in as them:
#   bash signed-in-link.sh <email> [next]   ->   talkapp://auth?token=...&next=...
# Opening that address on the phone (Maestro openLink) is what the app gets from "Open the Talk app", so journeys can
# start signed in on any page (e.g. /practice). Needs the stack (scripts/e2e-stack.mjs) and node, curl.
#   bash signed-in-link.sh --session <email>   ->   the learner's session cookies (a Cookie header)
# The token in the address works for 2 minutes only, and a slow simulator can take longer than that to reach the
# flow's openLink. Journeys therefore take the session and make the address right before they open it (fresh-link.js).
set -euo pipefail
session=
if [ "${1:-}" = --session ]; then session=1; shift; fi
email=$1
next=${2:-/}
site=${E2E_LOCAL_SITE:-http://127.0.0.1:${E2E_PORT:-3200}}
standin=${E2E_STANDIN_URL:-http://127.0.0.1:${E2E_STANDIN_PORT:-3901}}
jar=$(mktemp)
trap 'rm -f "$jar"' EXIT

body=$(node -e 'console.log(JSON.stringify({ email: process.argv[1], password: "e2e-test-pass-1", name: "App Tester", callbackURL: "/" }))' "$email")
curl -fsS -o /dev/null -c "$jar" -H "Content-Type: application/json" -H "Origin: $site" -d "$body" "$site/api/auth/sign-up/email"

# The email's link names the address the phone uses (localhost on Android); from this machine use the local one.
link=$(curl -fsS "$standin/_test/emails/latest?to=$(node -p 'encodeURIComponent(process.argv[1])' "$email")&wait=20000" |
  node -e 'let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => console.log(JSON.parse(s).link))')
path=$(node -p 'const u = new URL(process.argv[1]); u.pathname + u.search' "$link")
curl -fsS -o /dev/null -b "$jar" -c "$jar" "$site$path"

if [ -n "$session" ]; then
  # curl's cookie jar: tab-separated, name and value last; HttpOnly cookies start with "#HttpOnly_".
  cookies=$(sed -n 's/^#HttpOnly_//; /^#/d; /^$/d; p' "$jar" | awk -F '\t' 'NF >= 7 { printf "%s%s=%s", sep, $6, $7; sep = "; " }')
  [ -n "$cookies" ] || { echo "no session cookies" >&2; exit 1; }
  printf '%s\n' "$cookies"
  exit 0
fi

curl -sS -o /dev/null -D - -b "$jar" "$site/api/app-auth/done?next=$(node -p 'encodeURIComponent(process.argv[1])' "$next")" |
  tr -d '\r' | awk 'tolower($1) == "location:" { print $2 }' | grep '^talkapp://auth?token='
