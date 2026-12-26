# Links for posts, and what they brought

Every link in a post carries a label, so the admin dashboard can say which post brought people who started, made an
account and made a first recording.

```
https://talk.estifanos.dev/?utm_source=tiktok&utm_campaign=launch&utm_content=video-12
https://talk.estifanos.dev/?ref=reddit            the short form: channel only
```

| Label | Means | Example |
| --- | --- | --- |
| `utm_source` (or `ref`) | The channel. Required | `tiktok`, `youtube`, `reddit`, `x`, `producthunt` |
| `utm_campaign` | A push that spans posts | `launch`, `testers` |
| `utm_content` | The single post, video or ad | `video-12` |
| `utm_medium` | Optional: `social`, `ad`, `email` | |

The speaking guides label their own button: `guides / <guide>` (docs/search.md).

Letters, digits, dot, dash and underscore; everything is lower-cased and cut at 60 characters. Any page works:
`/pricing?utm_source=...` too. Never put a person's name or address in a label.

## How it works

- `src/proxy.ts` keeps the first label in the cookie `talk_from` for 30 days (`src/lib/signup-source.ts`). Signed-in
  people never get it.
- When a guest or an account is made, the label is stored once in `signup_sources` (`src/lib/accounts/auth.ts`). A
  guest's label moves with them into an account made after it, never into one they already had.
- Admin dashboard, People over time page (`/stats`), "Where people came from": started, accounts, first recording and
  Pro, per label, for people who joined in the chosen period. "On their own" is everyone without a labelled link.
- Not seen: someone who opens the link in one browser and signs up in another by themselves ("Open in Safari" below keeps the
  label), and people who install a phone app from
  the link. Views and clicks come from each channel's own numbers.
- It is in the privacy policy ("The link you came from"), in Download my data, and goes with the account.

## Links opened inside other apps

TikTok, Instagram, Facebook and others open links in their own small browser. It may refuse the microphone, and Google never
signs anyone in there. `src/lib/in-app-browser.ts` recognises them by user agent, and `src/components/open-in-browser.tsx`
shows the way to Safari or Chrome: when they tap Explore Talk, tap Continue with Google, or the microphone is refused. The
label goes along in the link. "Carry on here" is always offered.

What is known, December 2026:

| | Leaves by a button | Checked how |
| --- | --- | --- |
| Facebook, Threads, Messenger, LinkedIn, LINE | iPhone and Android | Published test tables (github.com/shalanah/inapp-debugger), not by us |
| Instagram | Android only; the menu on iPhone | Same |
| TikTok, WeChat | No: the app's menu, or copy the link | Same |
| X, Snapchat | Android only; the menu on iPhone | Same; on Android they are said to use the real browser anyway |
| Reddit, and apps that open Safari's or Chrome's own sheet | Not needed: it is the real browser | Reasoned, not tested |

No real app has been tried on a real phone yet. The tests play the apps with Chromium and their user agents
(`e2e/journeys/from-a-post.spec.ts`), so they prove Talk's side only.

## The preview of a shared link

Title and description are in `src/app/layout.tsx`; the picture is `src/app/opengraph-image.jpg`, drawn from the first
screen by `scripts/og-image.mjs`. Apps keep a preview they have already fetched for days, so check it before posting.
