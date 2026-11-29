# Privacy policy, terms and consent

Careful drafts in plain language, not legal advice. The owner reads them (Linear TAL-31). Written by thread F
(TAL-10); thread J (TAL-14) builds the screens and the clean-up job from this.

## Where things are

| What | Where |
| --- | --- |
| Privacy policy | `/privacy`, `src/app/privacy/page.tsx` |
| Terms of use | `/terms`, `src/app/terms/page.tsx` |
| Retention numbers | `src/lib/legal/retention.ts` |
| Outside companies | `src/lib/legal/processors.ts` |
| Consent wording (first recording, sign-up, desktop app, reminders) | `src/lib/legal/consent.ts` |
| Operator, contact address, minimum age, policy version | `src/lib/legal/site.ts` |

Both pages are public: `src/proxy.ts` lets them through without a sign-in, because Google's sign-in review and
visitors read them first. Keep them public when accounts replace the password gate.

## Retention the clean-up job enforces

Import the numbers from `RETENTION`; never copy them.

| Data | Kept | Notes |
| --- | --- | --- |
| Full audio of a recording, both tracks | Until analysed, 24 hours at most | Already true today (`pending-audio.ts`). Other people's audio is never kept beyond this. |
| Voice clips (the person's own voice) | 90 days from the recording | Unless the recording is marked Keep. |
| Transcript, scores, feedback, the other side's text | 1 year from the recording | Unless marked Keep. When it expires, also remove quotes from it held elsewhere (examples in `observations`, moments, generated chapter content). Numbers with no words may stay. |
| Recordings marked Keep | Until un-kept or deleted | Needs a Keep switch on a recording. |
| Voice fingerprint | Until "Forget my voice" or account deletion | |
| Account or guest profile, level, path progress, minutes | Until the account is deleted | No inactivity timer. Guests are treated exactly the same. |
| Server logs and error records | 30 days | |
| Backups | 35 days at most | Object-lock retention per file must not exceed this. |
| Payment records | As tax law requires | Kept after account deletion, without recordings. |

Consequences worth knowing:

- Anything that replays an old clip (a "then and now" comparison) reaches back 90 days only, unless kept.
- Deleting an account removes its rows and its audio prefix at once; backups age out within 35 days.
- A guest who lost their browser's ID cannot be matched to their data. It is not deleted on a timer; it ages out
  by the same numbers.

## Consent the screens record

- Before the first recording (web and phone, with or without an account): show `RECORDING_CONSENT`. Save the date
  and `POLICY_VERSION` against the user. Nothing is recorded or uploaded before the person agrees.
- When a guest creates an account, their consent record moves with the rest of their data.
- When `POLICY_VERSION` changes, ask again before the next recording.
- Desktop app: `DESKTOP_CONSENT` during set-up, with an unticked box; call recording stays off until it is ticked.
  `DESKTOP_CALL_REMINDER` as a notification each time a call recording starts.
- Dictation is its own choice (`DESKTOP_DICTATION_CONSENT`) and should start off. Today it is on by default
  (`desktop/README.md`); consent that is switched on in advance does not count as consent, so thread J should flip it.
- The desktop app does not share code with the site: copy the strings into it and keep a comment pointing here.

## Rules for every thread

- Sending personal data to a new outside service, keeping something longer, or collecting something new: update
  `src/lib/legal/` and the pages in the same pull request, and bump `POLICY_VERSION`.
- Alerts sent to Slack and uptime checks must not carry recordings, transcripts or email addresses.
- The policy says: no advertising cookies, no outside analytics, no model training on recordings, no marketing
  email. Adding any of these is the owner's decision first.

## Open points for the owner (TAL-31)

- `CONTACT_EMAIL` is `hello@talk.estifanos.dev`. It must be a working inbox before people are invited.
- The policy names him and Ethiopia as the operator and the governing law.
- Minimum age is 16.
- Hostinger is named as the server host, without a country.
- Which countries the first users are in. Until he says, the policy gives everyone the same GDPR-style rights.
