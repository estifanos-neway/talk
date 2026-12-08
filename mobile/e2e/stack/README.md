# App journeys on the test stack

Maestro flows that walk the real phone apps through Talk's test stack (`scripts/e2e-stack.mjs`, `e2e/README.md`):
fresh database, stand-ins for Google, email, speech and the clock. Plan step 2 (Linear TAL-60).

| Flow | Journey |
| --- | --- |
| `guest-start.yaml` | Explore Talk makes a guest and reaches the first question, then the warm-up |
| `microphone.yaml` | The warm-up recording starts: consent, the phone's microphone permission, the counter runs |
| `google.yaml` | Continue with Google opens outside the app (Apple's sheet / Chrome tab), the stand-in Google signs in, the app is signed in |
| `email-link.yaml` | Make an account by email in the app; the email's link opens in the phone's browser; "Open the Talk app" signs the app in |
| `keyboard.yaml` | The sign-up button stays reachable with the phone's keyboard up, and the form sends |
| `reminder.yaml` | Settings clears the status bar and notch (screenshots), and the daily reminder turns on by email (no web push in the app) |
| `offline.yaml`, `offline-back.yaml` | Android: cut off from the site, the app shows its own "No connection." page; Try again returns to the same site |
| `limit.yaml` | A learner with no minutes left sees the limit message on Practice; Get Pro says payments aren't open (Stripe is off here) |

Variables (Maestro `-e`): `SITE` and `STANDIN` (the stack as this machine reaches it, for the scripts), `EMAIL` (a fresh
`@talk.test` address per flow), `SESSION` (limit and reminder: the learner's session cookies from `signed-in-link.sh --session`; `fresh-link.js` turns them into the app's sign-in address right before `openLink`, because its token lasts 2 minutes). `e2e/android.sh` and `e2e/ios.sh` run
them; the app is built with `TALK_APP_URL` pointing at the stack (`localhost` on both: through `adb reverse` on Android, directly on the iPhone simulator, which shares the Mac's network).
