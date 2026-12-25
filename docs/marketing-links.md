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

Letters, digits, dot, dash and underscore; everything is lower-cased and cut at 60 characters. Any page works:
`/pricing?utm_source=...` too. Never put a person's name or address in a label.

## How it works

- `src/proxy.ts` keeps the first label in the cookie `talk_from` for 30 days (`src/lib/signup-source.ts`). Signed-in
  people never get it.
- When a guest or an account is made, the label is stored once in `signup_sources` (`src/lib/accounts/auth.ts`). A
  guest's label moves with them into an account made after it, never into one they already had.
- Admin dashboard, People over time page (`/stats`), "Where people came from": started, accounts, first recording and
  Pro, per label, for people who joined in the chosen period. "On their own" is everyone without a labelled link.
- Not seen: someone who opens the link in one browser and signs up in another, and people who install a phone app from
  the link. Views and clicks come from each channel's own numbers.
- It is in the privacy policy ("The link you came from"), in Download my data, and goes with the account.
