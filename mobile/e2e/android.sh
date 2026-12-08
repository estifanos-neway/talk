#!/usr/bin/env bash
# Runs the app journeys in a booted Android emulator (the "Android app" workflow). From mobile/:
#   E2E_STACK=1 bash e2e/android.sh   the journeys in e2e/stack/ against the test stack (app built with
#                                     TALK_APP_URL=http://localhost:3200, stack started with E2E_HOST=localhost)
#   bash e2e/android.sh               the read-only checks in e2e/*.yaml against whatever site the app loads
# Needs adb and maestro on PATH and a built debug APK. Screenshots and reports go to shots/.
set -u
export PATH="$HOME/.maestro/bin:$PATH"
mkdir -p shots
# A fresh CI emulator is slow for its first minutes and pops "System UI isn't responding" over the app.
# Hide those dialogs and give it time to settle before the journeys start.
adb shell settings put global hide_error_dialogs 1 || true
adb shell settings put secure anr_show_background 0 || true
adb shell input keyevent 82 || true
sleep 45
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell pm grant app.talk.mobile android.permission.RECORD_AUDIO || true
# The CI emulator has no sound card, so the web view's microphone is Chromium's fake one (a tone). The app's own path
# (Android permission, Capacitor's permission bridge, getUserMedia) is unchanged. WebView reads this file on
# debuggable system images such as the emulator's.
adb shell "echo '_ --use-fake-device-for-media-stream' > /data/local/tmp/webview-command-line" || true
# The emulator reaches the test stack as localhost (the site and the stand-in Google/email server). Plain http on any
# other address isn't a secure context, and the web view would hide the microphone (the live site is https).
adb reverse tcp:${E2E_PORT:-3200} tcp:${E2E_PORT:-3200} || true
adb reverse tcp:${E2E_STANDIN_PORT:-3901} tcp:${E2E_STANDIN_PORT:-3901} || true

# Maestro sometimes loses its own helper on the phone before a flow's first step ("Device server died", the iOS
# driver not answering). That says nothing about the app, so such a flow runs once more; any other failure counts.
lost_driver() { grep -qE "DeviceServerDiedException|Device server died|Failed to connect to the driver|XCTestDriver.*(unreachable|not running)" "shots/maestro-$1.xml" 2>/dev/null; }
# The CI emulator is slow and uneven: a different flow times out each run (google, email-link, never the same one
# twice in a row) while it passes on the next run. So a failed flow gets one more run on a fresh app; it must pass
# that run, and every second run is named in the log and in the job summary as SLOW, so flows that keep needing it
# stay visible.
retry_slow() {
  echo "RETRY $1 (second run: the Android emulator on CI timed out once)"
  echo "- SLOW: \`$1\` needed a second run" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
  cp "shots/maestro-$1.xml" "shots/maestro-$1-first-run.xml" 2>/dev/null || true
}
failed=0
run() { # run <flow> <name> [allowed] [maestro -e options...]
  local flow=$1 name=$2 allowed=${3:-}
  shift 3 2>/dev/null || shift $#
  if maestro test "$@" "e2e/$flow" --format junit --output "shots/maestro-$name.xml" ||
    { lost_driver "$name" && echo "RETRY $name (Maestro lost its helper on the phone)" && maestro test "$@" "e2e/$flow" --format junit --output "shots/maestro-$name.xml"; } ||
    { [ "$allowed" != allowed ] && retry_slow "$name" && maestro test "$@" "e2e/$flow" --format junit --output "shots/maestro-$name.xml"; }; then
    echo "PASS $name"
  elif [ "$allowed" = allowed ]; then
    echo "FAIL $name (allowed for now)"
  else
    echo "FAIL $name"; failed=1
  fi
  adb exec-out screencap -p > "shots/android-after-$name.png" || true
}

if [ "${E2E_STACK:-}" = 1 ]; then
  vars=(-e SITE="http://127.0.0.1:${E2E_PORT:-3200}" -e STANDIN="http://127.0.0.1:${E2E_STANDIN_PORT:-3901}")
  stamp=$(date +%s)
  run stack/guest-start.yaml guest-start "" "${vars[@]}"
  run stack/microphone.yaml microphone "" "${vars[@]}"
  run stack/google.yaml google "" "${vars[@]}" -e EMAIL="android-google-$stamp@talk.test"
  run stack/email-link.yaml email-link "" "${vars[@]}" -e EMAIL="android-email-$stamp@talk.test"
  limit_email="android-limit-$stamp@talk.test"
  if session=$(bash e2e/stack/signed-in-link.sh --session "$limit_email"); then
    run stack/limit.yaml limit "" "${vars[@]}" -e EMAIL="$limit_email" -e SESSION="$session"
  else
    echo "FAIL limit (could not make a signed-in learner)"; failed=1
  fi
  run stack/keyboard.yaml keyboard "" "${vars[@]}" -e EMAIL="android-keyboard-$stamp@talk.test"
  reminder_email="android-reminder-$stamp@talk.test"
  if session=$(bash e2e/stack/signed-in-link.sh --session "$reminder_email"); then
    run stack/reminder.yaml reminder "" "${vars[@]}" -e EMAIL="$reminder_email" -e SESSION="$session"
  else
    echo "FAIL reminder (could not make a signed-in learner)"; failed=1
  fi
  # No connection: cut the emulator off from the test stack, open the app, then let it back and tap Try again.
  adb reverse --remove tcp:${E2E_PORT:-3200} || true
  run stack/offline.yaml offline "" "${vars[@]}"
  adb reverse tcp:${E2E_PORT:-3200} tcp:${E2E_PORT:-3200} || true
  run stack/offline-back.yaml offline-back "" "${vars[@]}"
else
  run welcome.yaml welcome
  # Needs /api/app-auth/* on the site the app loads; "allowed" comes off once that is deployed.
  run google.yaml google allowed
fi

find . "$HOME/.maestro" \( -name '0[0-9]-*.png' -o -name 'stack-*.png' \) -not -path './shots/*' -exec cp {} shots/ \; 2>/dev/null || true
cp -R "$HOME/.maestro/tests" shots/maestro-debug 2>/dev/null || true
exit $failed
