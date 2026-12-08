#!/usr/bin/env bash
# Runs the app journeys in a booted iPhone simulator (the "Mobile app" workflow). From mobile/:
#   E2E_STACK=1 bash e2e/ios.sh <udid>   the journeys in e2e/stack/ against the test stack (app built with
#                                        TALK_APP_URL=http://localhost:3200, stack started with E2E_HOST=localhost)
#   bash e2e/ios.sh <udid>               the read-only checks in e2e/*.yaml against whatever site the app loads
# Needs xcrun, maestro on PATH and the simulator build in build/. Screenshots and reports go to shots/.
# The simulator shares the Mac's network, so the stack is plain localhost: a secure context, like the https live site.
set -u
udid=$1
export PATH="$HOME/.maestro/bin:$PATH"
mkdir -p shots
xcrun simctl install "$udid" build/Build/Products/Debug-iphonesimulator/App.app
# The microphone permission is asked once per install; grant it up front so the journey reaches the page's own steps.
xcrun simctl privacy "$udid" grant microphone app.talk.mobile || true

# Maestro sometimes loses its own helper on the phone before a flow's first step ("Device server died", the iOS
# driver not answering). That says nothing about the app, so such a flow runs once more; any other failure counts.
lost_driver() { grep -qE "DeviceServerDiedException|Device server died|Failed to connect to the driver|XCTestDriver.*(unreachable|not running)" "shots/maestro-$1.xml" 2>/dev/null; }
# The CI Mac's simulator is slow and uneven: on main and on pull requests a different flow times out each run (guest-start,
# google, keyboard, limit, never the same one twice in a row), while the same flows pass on the next run. So a failed
# flow gets one more run on a fresh app; it must pass that run, and every second run is named in the log and in the job
# summary as SLOW, so flows that keep needing it stay visible.
retry_slow() {
  echo "RETRY $1 (second run: the iPhone simulator on CI timed out once)"
  echo "- SLOW: \`$1\` needed a second run" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
  cp "shots/maestro-$1.xml" "shots/maestro-$1-first-run.xml" 2>/dev/null || true
}
failed=0
run() { # run <flow> <name> [allowed] [maestro -e options...]
  local flow=$1 name=$2 allowed=${3:-}
  shift 3 2>/dev/null || shift $#
  if maestro --device "$udid" test "$@" "e2e/$flow" --format junit --output "shots/maestro-$name.xml" ||
    { lost_driver "$name" && echo "RETRY $name (Maestro lost its helper on the phone)" && maestro --device "$udid" test "$@" "e2e/$flow" --format junit --output "shots/maestro-$name.xml"; } ||
    { [ "$allowed" != allowed ] && retry_slow "$name" && maestro --device "$udid" test "$@" "e2e/$flow" --format junit --output "shots/maestro-$name.xml"; }; then
    echo "PASS $name"
  elif [ "$allowed" = allowed ]; then
    echo "FAIL $name (allowed for now)"
  else
    echo "FAIL $name"; failed=1
  fi
  xcrun simctl io "$udid" screenshot "shots/iphone-after-$name.png" >/dev/null 2>&1 || true
}

if [ "${E2E_STACK:-}" = 1 ]; then
  vars=(-e SITE="http://127.0.0.1:${E2E_PORT:-3200}" -e STANDIN="http://127.0.0.1:${E2E_STANDIN_PORT:-3901}")
  stamp=$(date +%s)
  run stack/guest-start.yaml guest-start "" "${vars[@]}"
  run stack/microphone.yaml microphone "" "${vars[@]}"
  run stack/google.yaml google "" "${vars[@]}" -e EMAIL="iphone-google-$stamp@talk.test"
  # Maestro's iPhone driver can't see inside Safari (its tip bubble and the page's "Open the Talk app"), so this one is
  # reported but allowed to fail on iPhone; the same journey must pass on Android (TAL-60).
  run stack/email-link.yaml email-link allowed "${vars[@]}" -e EMAIL="iphone-email-$stamp@talk.test"
  limit_email="iphone-limit-$stamp@talk.test"
  if session=$(bash e2e/stack/signed-in-link.sh --session "$limit_email"); then
    run stack/limit.yaml limit "" "${vars[@]}" -e EMAIL="$limit_email" -e SESSION="$session"
    [ "$failed" = 0 ] || node e2e/stack/server-saw.mjs "$limit_email" || true
  else
    echo "FAIL limit (could not make a signed-in learner)"; failed=1
  fi
  run stack/keyboard.yaml keyboard "" "${vars[@]}" -e EMAIL="iphone-keyboard-$stamp@talk.test"
  reminder_email="iphone-reminder-$stamp@talk.test"
  if session=$(bash e2e/stack/signed-in-link.sh --session "$reminder_email"); then
    run stack/reminder.yaml reminder "" "${vars[@]}" -e EMAIL="$reminder_email" -e SESSION="$session"
  else
    echo "FAIL reminder (could not make a signed-in learner)"; failed=1
  fi
else
  run welcome.yaml welcome
  run google.yaml google
fi

find . "$HOME/.maestro" \( -name '0[0-9]-*.png' -o -name 'stack-*.png' \) -not -path './shots/*' -exec cp {} shots/ \; 2>/dev/null || true
cp -R "$HOME/.maestro/tests" shots/maestro-debug 2>/dev/null || true
# The simulator's own log can pass 100 MB, too big for the screenshots branch.
find shots/maestro-debug -name "device-simulator.log" -delete 2>/dev/null || true
exit $failed
