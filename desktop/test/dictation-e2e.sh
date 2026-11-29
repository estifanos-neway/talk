#!/usr/bin/env bash
# End-to-end test of always-on dictation on a Linux machine with no screen or sound card:
#   virtual screen, a virtual mic (PulseAudio null sink), and a stand-in "other app" (parecord) that uses the mic
#   while the fixture plays into it. Talk should listen only while that app records, then upload the hour's
#   dictation (shortened to seconds here) as one "dictation" recording.
# Expects the web app at $TALK_SERVER_URL (default http://127.0.0.1:3100) with TALK_DATA_DIR=~/.talk-test.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(cd .. && pwd)"
FIX="$ROOT/test/fixtures/${FIXTURE:-standup}"
WORK="$(mktemp -d)"
LOG="$WORK/app.log"
export DISPLAY=:98
export TALK_TEST=1 TALK_USER_DATA="$WORK/userdata" TALK_SERVER_URL="${TALK_SERVER_URL:-http://127.0.0.1:3100}"
export TALK_API_TOKEN="$(grep '^TALK_API_TOKEN=' "$ROOT/.env.local" | cut -d= -f2-)"
export TALK_DICTATION_IDLE_SEC=8 TALK_DICTATION_MIN_SEC=5 TALK_SETTINGS_SHOT="${TALK_SETTINGS_SHOT:-$WORK/settings.png}"
export TALK_CALL_CONSENT=1 TALK_DICTATION=1  # answer the set-up questions (consent.cjs)

cleanup() {
  kill $(jobs -p) 2>/dev/null || true
  pactl unload-module module-remap-source 2>/dev/null || true
  pactl unload-module module-null-sink 2>/dev/null || true
}
trap cleanup EXIT

[ -f "$FIX/mic.wav" ] || { echo "Missing fixtures: run 'npm run fixtures' in the web app first"; exit 1; }
ffmpeg -loglevel error -y -i "$FIX/mic.wav" -t 22 "$WORK/clip.wav"

pgrep -f "Xvfb :98" >/dev/null || { Xvfb :98 -screen 0 1280x900x24 >/dev/null 2>&1 & sleep 1; }
openbox >/dev/null 2>&1 &
pulseaudio --check 2>/dev/null || pulseaudio --start --exit-idle-time=-1 >/dev/null 2>&1
pactl load-module module-null-sink sink_name=talk_mic sink_properties=device.description=TalkMic >/dev/null
pactl load-module module-remap-source master=talk_mic.monitor source_name=talk_mic_in source_properties=device.description=TalkMicInput >/dev/null
pactl set-default-source talk_mic_in

npx electron . >"$LOG" 2>&1 &
sleep 5

wait_for() { # pattern timeout
  for _ in $(seq 1 "$2"); do grep -q "$1" "$LOG" && return 0; sleep 1; done
  echo "Timed out waiting for: $1"; tail -30 "$LOG"; exit 1
}

echo "Nothing uses the mic: Talk shouldn't listen"
sleep 4
if grep -q "dictation snippet started" "$LOG"; then echo "FAIL: listened with no other app on the mic"; exit 1; fi
echo "  PASS"

echo "Another app ('Notes') starts using the mic while you speak"
parecord --device=talk_mic_in --client-name=Notes /dev/null &
NOTES=$!
wait_for "dictation snippet started (Notes)" 15
echo "  PASS  listening"
paplay --device=talk_mic "$WORK/clip.wav"
kill $NOTES
wait_for "dictation snippet ended" 15
echo "  PASS  stopped when Notes let go of the mic"

echo "Waiting for the (shortened) hour to close and upload"
wait_for "dictation hour finished" 30
wait_for "uploaded, session" 60
SESSION=$(grep -o "uploaded, session [a-z0-9-]*" "$LOG" | tail -1 | awk '{print $3}')
echo "  uploaded session $SESSION"

for _ in $(seq 1 90); do
  STATUS=$(curl -s -H "Authorization: Bearer $TALK_API_TOKEN" "$TALK_SERVER_URL/api/sessions/$SESSION")
  echo "$STATUS" | grep -q processing || break
  sleep 3
done
echo "$STATUS" | grep -q '"done"' || { echo "$STATUS"; tail -20 "$LOG"; exit 1; }

# The finished report, read from the test server's database (E2E_DATABASE_URL, else DATABASE_URL).
ROW=$(psql "${E2E_DATABASE_URL:-$DATABASE_URL}" -tAc "SELECT row_to_json(s) FROM (SELECT source, topic, duration_sec, report FROM sessions WHERE id = '$SESSION') s")
node -e '
const row = JSON.parse(process.argv[1]);
const r = row.report;
const checks = [
  ["saved as dictation (weaker evidence than a meeting)", row.source === "dictation"],
  ["topic names the app and the hour", /^Dictation in Notes, \d\d:00$/.test(row.topic || "")],
  ["your speech was transcribed", r.pronunciation.words.length > 15],
  ["only the snippet was kept (not the quiet time)", row.duration_sec < 40],
];
let failed = 0;
for (const [label, ok] of checks) { console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`); if (!ok) failed++; }
console.log(`  topic: ${row.topic}; ${Math.round(row.duration_sec)}s; words: ${r.pronunciation.words.length}`);
process.exit(failed ? 1 : 0);
' "$ROW" 2>/dev/null
echo "Dictation end-to-end test passed"
