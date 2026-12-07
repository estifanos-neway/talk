# Talk for iPhone and Android

One set of screens: the app is a native shell (Capacitor 8) around the live web app at https://talk.estifanos.dev,
so every web change ships to the phone apps at once, with no store update. The shell adds what a browser tab can't:
an app icon and splash, microphone permission, and a home-screen app that stays signed in.

| | |
| --- | --- |
| App id | `app.talk.mobile` (change in `capacitor.config.js` before the first store upload; it can't change after) |
| Loads | `server.url` in `capacitor.config.js` (the live site; `TALK_APP_URL` points a test build elsewhere). `www/offline.html` (made from `offline.template.html` on `npx cap sync`) shows when there's no connection |
| Microphone | Android: `RECORD_AUDIO` in `android/app/src/main/AndroidManifest.xml`; iOS: `NSMicrophoneUsageDescription` in `ios/App/App/Info.plist`. The page asks with `getUserMedia`; the system prompt appears the first time |
| Guest limit per phone | Before the site loads, the app sets the cookie `talk_device`: a hash of an ID that survives deleting and reinstalling the app (iPhone: random ID in the keychain, `DeviceId` in `ios/App/App/SceneDelegate.swift`; Android: `ANDROID_ID`, `DeviceIdPlugin.java`). Free minutes without an account follow the phone (`docs/limits.md`). Android backups are off (`allowBackup="false"`) so a reinstall starts clean |
| Icon and splash | Made from the web app's painting and wordmark (`scripts/make-art.mjs` → `assets/`), then every size by `@capacitor/assets` |
| Safe areas | The web app pads for the status bar and home indicator (`env(safe-area-inset-*)` in `src/app/globals.css`) |

## What was done on the server, and what needs a computer with the toolchains

- Done here: the project, both native platforms generated (`android/`, `ios/`), icons and splash in every size,
  permissions, `npx cap sync`. Not built: the server has no Java or Android SDK, and iOS builds need a Mac.
- Nothing has been submitted to any store and no paid accounts were used.

## Builds without a computer (GitHub Actions)

Two workflows build and test the real apps; nothing is signed.

| Workflow | Runs | What it does |
| --- | --- | --- |
| **Android app** (`android.yml`) | pull requests and merges that change the app or sign-in | Debug APK (artifact `Talk-android-debug`), then the journeys in `e2e/` in an Android emulator; screenshots on the `android-screenshots` branch |
| **Mobile app** (`mobile.yml`) | merges that change the app or sign-in, before a deploy (`workflow_call`), pull requests that touch the iPhone app | iPhone simulator build, the same journeys; screenshots on the `mobile-screenshots` branch |

Both load the live site unless the `url` input (or repository variable `TALK_APP_TEST_URL`) names a test site:
`TALK_APP_URL=<url> npx cap sync` bakes it into the build (`capacitor.config.js`). Journeys are Maestro flows in
`e2e/*.yaml`; `e2e/android.sh` runs them on Android.

## Build for Android (any Mac, Windows or Linux computer)

1. Install [Android Studio](https://developer.android.com/studio) (it brings Java 21 and the SDK). Capacitor 8 needs
   Java 21: on a Mac without Android Studio, `brew install openjdk@21 android-commandlinetools` and set
   `JAVA_HOME=/opt/homebrew/opt/openjdk@21` works too (Java 17 fails with "invalid source release: 21").
2. ```bash
   cd mobile
   npm install
   npx cap sync android
   npx cap open android        # opens Android Studio
   ```
3. Plug in a phone with USB debugging on (or start an emulator) and press **Run**.
   For a file to share: **Build > Build App Bundle(s) / APK(s) > Build APK(s)**.

Command line instead of Android Studio (with `ANDROID_HOME` set): `cd android && ./gradlew assembleDebug`
→ `android/app/build/outputs/apk/debug/app-debug.apk`.

## Build for iPhone (needs a Mac with Xcode 16+)

```bash
cd mobile
npm install
npx cap sync ios
npx cap open ios              # opens Xcode
```

In Xcode: select the **App** target → **Signing & Capabilities** → choose your Apple ID team (a free Apple ID can
run it on your own phone for 7 days; TestFlight and the App Store need the paid developer program). Pick your
iPhone and press **Run**.

## After changing the icon, splash or config

```bash
npm run assets   # remakes assets/ from the painting, then every iOS and Android size
npx cap sync     # copies config and www/ into both platforms
```

## Things to check on a real phone

1. Sign in, then close and reopen the app: still signed in.
2. Practise: the microphone prompt appears once; recording and scoring work.
3. The header sits below the status bar and nothing hides behind the home indicator.
4. Airplane mode, then open the app: the "No connection" page shows, and **Try again** works once back online.
5. Play a clip of your own voice: sound comes out of the speaker (not the earpiece).
