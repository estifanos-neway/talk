#!/usr/bin/env bash
# End-to-end test of the desktop app on a Linux machine with no screen or sound card:
#   virtual screen (Xvfb + openbox), virtual audio (PulseAudio null sinks), a fake "Google Meet" window,
#   and the stand-up fixture played into a virtual mic and virtual call audio.
# Expects the web app running at $TALK_SERVER_URL (default http://127.0.0.1:3100) with TALK_DATA_DIR=~/.talk-test.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(cd .. && pwd)"
FIX="$ROOT/test/fixtures/${FIXTURE:-standup}"
WORK="$(mktemp -d)"
LOG="$WORK/app.log"
export DISPLAY=:97
export TALK_TEST=1 TALK_USER_DATA="$WORK/userdata" TALK_SERVER_URL="${TALK_SERVER_URL:-http://127.0.0.1:3100}"
export TALK_API_TOKEN="$(grep '^TALK_API_TOKEN=' "$ROOT/.env.local" | cut -d= -f2-)"
export TALK_CALL_AUDIO_DEVICE="TalkCallInput" TALK_MIN_CALL_SECONDS=20
export TALK_CALL_CONSENT=1 TALK_DICTATION=1  # answer the set-up questions (consent.cjs)

cleanup() {
  kill $(jobs -p) 2>/dev/null || true
  pactl unload-module module-remap-source 2>/dev/null || true
  pactl unload-module module-null-sink 2>/dev/null || true
}
trap cleanup EXIT

[ -f "$FIX/mic.wav" ] || { echo "Missing fixtures: run 'npm run fixtures' in the web app first"; exit 1; }

pgrep -f "Xvfb :97" >/dev/null || { Xvfb :97 -screen 0 1280x800x24 >/dev/null 2>&1 & sleep 1; }
openbox >/dev/null 2>&1 &
pulseaudio --check 2>/dev/null || pulseaudio --start --exit-idle-time=-1 >/dev/null 2>&1
pactl load-module module-null-sink sink_name=talk_mic sink_properties=device.description=TalkMic >/dev/null
pactl load-module module-null-sink sink_name=talk_call sink_properties=device.description=TalkCall >/dev/null
# Chromium ignores "monitor" sources, so expose each sink's monitor as a regular input device.
pactl load-module module-remap-source master=talk_mic.monitor source_name=talk_mic_in source_properties=device.description=TalkMicInput >/dev/null
pactl load-module module-remap-source master=talk_call.monitor source_name=talk_call_in source_properties=device.description=TalkCallInput >/dev/null
pactl set-default-source talk_mic_in

npx electron . >"$LOG" 2>&1 &
sleep 4

wait_for() { # pattern timeout
  for _ in $(seq 1 "$2"); do grep -q "$1" "$LOG" && return 0; sleep 1; done
  echo "Timed out waiting for: $1"; tail -20 "$LOG"; exit 1
}

echo "Opening a fake Google Meet window"
xmessage -title "Meet - abc-defg-hij - Google Chrome" "Fake meeting" &
MEET=$!
wait_for "recording started" 20
grep "recording started" "$LOG" | tail -1

echo "Playing the meeting into the virtual mic and call audio"
paplay --device=talk_mic "$FIX/mic.wav" &
paplay --device=talk_call "$FIX/others.wav"
sleep 2

echo "Leaving the meeting"
kill $MEET
wait_for "uploaded, session" 60
SESSION=$(grep -o "uploaded, session [a-z0-9-]*" "$LOG" | tail -1 | awk '{print $3}')
echo "Uploaded session $SESSION"

for _ in $(seq 1 90); do
  STATUS=$(curl -s -H "Authorization: Bearer $TALK_API_TOKEN" "$TALK_SERVER_URL/api/sessions/$SESSION")
  echo "$STATUS" | grep -q processing || break
  sleep 3
done
echo "$STATUS"
echo "$STATUS" | grep -q '"done"' || { tail -20 "$LOG"; exit 1; }

# The finished report, read from the test server's database (E2E_DATABASE_URL, else DATABASE_URL).
ROW=$(psql "${E2E_DATABASE_URL:-$DATABASE_URL}" -tAc "SELECT row_to_json(s) FROM (SELECT topic, report FROM sessions WHERE id = '$SESSION') s")
node -e '
const row = JSON.parse(process.argv[1]);
const r = row.report;
const checks = [
  ["topic comes from the meeting window", /abc-defg-hij/.test(row.topic || "")],
  ["has the other people as a separate track", (r.conversation || []).some((t) => t.speaker === "others")],
  ["your speech was transcribed", r.pronunciation.words.length > 40],
  ["no colleague lines in your track", !/anything blocking you/i.test(r.pronunciation.transcript)],
  ["grammar feedback found \"users was\"", r.coach.grammarIssues.some((g) => /users was/i.test(g.original))],
];
let failed = 0;
for (const [label, ok] of checks) { console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`); if (!ok) failed++; }
console.log(`  topic: ${row.topic}; words: ${r.pronunciation.words.length}; turns: ${(r.conversation || []).length}`);
process.exit(failed ? 1 : 0);
' "$ROW" 2>/dev/null
if grep -q "dictation snippet started" "$LOG"; then echo "  FAIL  dictation listened during the call"; exit 1; fi
echo "  PASS  dictation stayed quiet during the call"
echo "Desktop end-to-end test passed"
