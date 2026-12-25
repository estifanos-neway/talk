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

## What is built (TAL-14)

| What | Where |
| --- | --- |
| "Before you record" step (web and phone): one unticked checkbox "I agree to the privacy policy and terms" (links to /privacy), Continue off until ticked | `src/components/recording-consent.tsx`, opened by `ensureRecordingConsent()` in `src/lib/consent-client.ts` from the recorder (`use-recorder.ts`) and both upload forms |
| Server check: no audio without consent to the current `POLICY_VERSION` | `src/lib/consent.ts`, in `/api/sessions`, `/api/uploads`, `/api/drills`, `/api/chapters/[id]/attempt`, `/api/accent` (a new route that takes audio must call it too). Desktop-key requests are let through: the app asks on the computer. |
| Consent records | `consents` table (user, kind, policy version, date), `/api/consent` (GET, POST agree, DELETE withdraw). Moves with a guest's data. |
| Settings page (download, delete, withdraw, privacy links) | `/settings`, `src/components/account-actions.tsx` |
| Download my data | `/api/account/export`: a ZIP with `talk-data.json` (`exportUserData`) and the voice clips (`src/lib/zip.ts`) |
| Delete my account | `/api/account/delete` with `{confirm: "delete"}`: audio prefix, then the user row (everything cascades; spending and the sign-in log keep their rows with no user) |
| Keep and Delete on one recording | "A closer listen" page, `src/components/recording-actions.tsx`, `/api/sessions/[id]/keep`, `DELETE /api/sessions/[id]` |
| Clean-up job | `src/lib/retention.ts`, started by `src/instrumentation.ts` in each web server, every 6 hours, one server at a time (advisory lock). `TALK_RETENTION=0` turns it off. |
| Desktop app questions and call reminder | `desktop/src/consent.cjs`, `settings.html`; dictation off by default |

The clean-up job removes: waiting uploads after 24 hours; clip folders 90 days after the recording (unless kept) or
as soon as their recording is gone; after a year (unless kept) the recording row with its transcript and feedback,
its lessons and moments, read-aloud attempts, the transcript of chapter takes, quotes in the evidence, generated
exercises (made again when opened) and finished analysis jobs (they hold the title and any error); the sign-in log after 30 days. Server logs and backups age out on the server.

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

## The link people came from

A labelled link in one of Talk's own posts leaves a cookie (`talk_from`, 30 days, the post's label, no ID) and one row in
`signup_sources` when the person starts. First-party only: no analytics company sees it. `docs/marketing-links.md`.

## The address someone leaves while free recordings are paused

One row in `reopen_notes`, deleted as its one email is sent (`src/lib/limits/reopen.ts`). Not a mailing list: never use it for anything else.

## Rules for every thread

- Sending personal data to a new outside service, keeping something longer, or collecting something new: update
  `src/lib/legal/` and the pages in the same pull request, and bump `POLICY_VERSION`.
- Alerts sent to Slack and uptime checks must not carry recordings, transcripts or email addresses.
- The policy says: no advertising cookies, no outside analytics, no model training on recordings, no marketing
  email. Adding any of these is the owner's decision first.

## Open points for the owner (TAL-31)

- `CONTACT_EMAIL` is `hello@talk.estifanos.dev`. It must be a working inbox before people are invited.
- The pages name "Talk" as the operator, never the owner personally, and name no country or governing law (his call, 2026-12-01). The contact address still carries his name in the domain until the domain move.
- Minimum age is 16. It is in the terms; the consent checkbox no longer repeats it (his call, 2026-12-01).
- Hostinger is named as the server host, without a country.
- Which countries the first users are in. Until he says, the policy gives everyone the same GDPR-style rights.
