#!/usr/bin/env bash
# Runs the app journeys in a booted Android emulator (the "Android app" workflow). From mobile/:
#   bash e2e/android.sh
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

failed=0
run() { # run <flow> <name> [allowed-to-fail]
  if maestro test "e2e/$1" --format junit --output "shots/maestro-$2.xml"; then
    echo "PASS $2"
  elif [ "${3:-}" = allowed ]; then
    echo "FAIL $2 (allowed for now)"
  else
    echo "FAIL $2"; failed=1
  fi
  adb exec-out screencap -p > "shots/android-after-$2.png" || true
}

run welcome.yaml welcome
# Needs /api/app-auth/* on the site the app loads; "allowed" comes off once that is deployed.
run google.yaml google allowed

find . "$HOME/.maestro" -name '0[0-9]-*.png' -not -path './shots/*' -exec cp {} shots/ \; 2>/dev/null || true
cp -R "$HOME/.maestro/tests" shots/maestro-debug 2>/dev/null || true
exit $failed
