# Overnight report, 2026-11-24/25

All web items are live at https://talk.estifanos.dev (branch `phase-1-web-practice`). Multiple users is on its own
branch and **not** live. Screenshots (phone 390×844, desktop 1440×900) are in this folder.

| Item | State | Commit | Screenshots |
| --- | --- | --- | --- |
| 1. Goals screen (`/goals`) | Live | 173be60 | goals-*, path-goal-chip-* |
| 2. What's holding you back (`/issues`) | Live | c69748b | issues-*, today-* |
| 3. Progress (`/progress`) | Live | 92fd921 | progress-* |
| Multiple users | Branch `multi-user`, ready for your go-ahead | 0459ddc | multi-user-* |
| 4. Sound practice, A closer listen restyled | Live | 19eccd9 | sound-practice-*, closer-listen-* |
| 6. Desktop: always-on dictation, settings window | Pushed (desktop app, no web deploy needed) | 94855d5 | desktop-settings.png |
| 7. Phone apps (Capacitor) | Project ready, not built | 25fb148 | mobile-icon.png |

## 1. Goals

- Add a goal in your own words, see what Talk took from it (what it will listen for, where practice will be set),
  then "Keep this goal" or "Not quite". Nothing is saved until you keep it.
- Not a speaking goal ("learn to bake bread"): a kind message with an example.
- Focus areas and "Just my accent" sounds as chips; saving refreshes the path.
- Reach it from the "+" at the start of the path's goal row and from the menu (Goals).

## 2. What's holding you back

- The top 3 issues, each with your own words, a "You" clip where one was saved, one line on why it matters, and
  "Practise it" into its chapter. Pronunciation issues get "That's just my accent".
- Too few recordings: says how many more, on how many more days. A row on Today links to it.
- Your real data currently shows "Nothing stands out right now" plus what Talk is watching (a copy was checked).

## 3. Progress

- Then and now bars per skill on your path, from real recordings only, shown only with 4+ recordings over 3+ days;
  chapters done, mastered, recordings. Linked from the menu and the path's "done" count.
- On a copy of your real data: fewer long hesitations and precise words are Better; word forms is Slipping.

## Multiple users (not deployed)

- A data folder per account; your data stays where it is and becomes the owner's. Email sign-in, per-account
  desktop keys on Connect, invite links, sign-up closed by default.
- 15 unit tests for isolation, and an end-to-end run on a copy of test data.
- Everything you need to decide, deploy or roll back: `docs/multi-user.md` on that branch.
- The new sign-in and sign-up pages (Modern Gallery) ship with this branch.

## 6. Desktop app

- Always-on dictation: listens only while another app uses the mic, never during calls; "Pause dictation for an
  hour", "Never listen in <app>", tray indicator; one recording per hour, uploaded quietly as dictation.
- Settings window in the Modern Gallery look, with a Dictation section.
- Tested on this server with a virtual mic: listens only when another app records, stops when it stops, uploads
  one dictation recording; the call test still passes and dictation stays quiet during calls.
- Mac and Windows mic detection are written but untested: section 4 of `docs/mac-checklist.md`.

## 7. Phone apps

- `mobile/`: a Capacitor shell for iPhone and Android around the live site, with mic permissions, icon and splash
  from the painting, and an offline page. The web app now keeps clear of the status bar and home indicator.
- Not built: this server has no Java or Android SDK (I didn't install them), and iOS needs a Mac. Steps are in
  `mobile/README.md`.

## Needs your decision

1. Multiple users: read `docs/multi-user.md` on branch `multi-user` and say go.
2. Dictation is **on by default** in the desktop app (with a one-time notification). Say if you'd rather have it
   off until the user turns it on.
3. Phone app id `app.talk.mobile` is a placeholder; pick the final one before any store upload.

## Notes

- The chapter player already covered minimal-pair listening (sounds) and 60/45/30-second retells (fluency), so
  nothing was added there.
- Test copies I made: `~/.talk-test-mu` (multi-user) and `~/.talk-test-su` (single-user). Safe to delete.
  `~/.talk` was never touched beyond the live app's normal use.
- "That's just my accent" on the issues screen couldn't be clicked through end to end: the test data has no
  pronunciation issue. The same action on the Goals screen was tested.
