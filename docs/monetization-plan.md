# Talk: monetization and growth plan

Last updated: 2026-11-23

## The short version

Talk launches as freemium: free users get every feature at full quality, limited by speaking minutes, then upgrade to **Pro at $9.99 a month for 150 speaking minutes**, with paid top-ups. Growth runs on paid ads from day one inside a **$200–400 monthly budget**, plus faceless AI-made short videos and a Product Hunt and Hacker News launch. Silence is never billed and only the user's own voice is scored, so a typical Pro user leaves about $6 profit a month.

## Decisions

| Topic | Decision |
| --- | --- |
| Audience | Anyone who wants to speak better, mainly non-native speakers who already speak some English. Work, students and job seekers alike |
| Pitch | "Your meetings are your English lessons" |
| Free tier | Freemium, every feature at full quality: 60 speaking minutes in the first month, then 15 a month. Longer recordings are cut to the limit and still analysed |
| Pro | $9.99 a month, 150 speaking minutes |
| Top-ups | 75 extra speaking minutes for $5, the same per-minute rate as Pro |
| Regional pricing | No |
| Weekly progress report | Everyone; free users for their first month |
| Referral reward | A free Pro month when the referred friend pays their first subscription |
| Affiliates | No |
| Lifetime deals | No |
| Budget | $200–400 a month for ads, AI and hosting together |
| Content | Faceless, made and clipped with AI |
| Sign-in | Google and email |
| Entry point | Web and desktop app both |
| Payments | Stripe, set up through US contacts |
| Founder time | 4–8 hours a day |

## What comparable apps charge

Approximate list prices; most discount heavily on yearly plans.

| App | What it does | Price (approx.) |
| --- | --- | --- |
| ELSA Speak | Pronunciation scoring, lessons | about $12/mo, $75–100/yr |
| Speak | AI conversation practice | about $20/mo, $99/yr |
| BoldVoice | Accent and pronunciation coaching | about $15/mo, $100/yr |
| Praktika | AI tutor avatars | about $10–15/mo |
| Yoodli | Speech coaching on recordings and calls | Free tier, Pro about $10–20/mo |
| Poised | Live meeting feedback (fillers, pace) | Free tier, Pro about $20/mo |

**Where Talk is different:** the others either drill you on lessons (ELSA, Speak, BoldVoice) or coach delivery in meetings (Yoodli, Poised). Talk is the only one that turns your own real meetings into an English lesson path. That is the line to sell: *"Your meetings are your English lessons."*

## What a user costs

Usage is counted in **speaking minutes**, the minutes of the user's own voice, and one costs about **$0.045** all-in. Silence is cut from both tracks before any paid call; the others' speech is only transcribed for context. Prices come from Talk's own cost tracking (`src/lib/pricing.ts`).

| Activity | Cost (approx.) |
| --- | --- |
| 1-hour meeting where the user speaks 20 min | $0.83 ($0.042 a minute) |
| 2-minute practice clip | $0.10 ($0.05 a minute) |
| Free user, 60 min in month one then 15 a month | $2.70 at most in month one, then $0.68 at most a month |

## Pro at $9.99

You keep about $8.90 per Pro user after payment fees (about $0.59) and hosting (about $0.50). Break-even is about 195 speaking minutes, so even a user who maxes out the plan stays profitable.

| Pro user | Speaking minutes | AI cost | Profit (approx.) |
| --- | --- | --- | --- |
| Uses all 150 | 150 | $6.75 | $2.15 |
| Typical | about 60 | $2.70 | $6.20 (62%) |
| Top-up: 75 more minutes for $5 | 75 | $3.38 | $1.15 |

Per 100 sign-ups, if 4 pay: the 96 free users cost about $104 once in their first month (about $1 per sign-up, cheaper than an ad-driven sign-up), then about $26 a month, which the 4 Pro users' $24.80 profit roughly covers. Free users who go quiet cost nothing, so the real figure is usually lower.

## Acquisition at $200–400 a month

Expected: 300–800 sign-ups in the first 3 months, 15–40 paying users if 3–5% convert.

| Item | Monthly |
| --- | --- |
| Paid ads (Meta, TikTok), a few test countries | $80–150 |
| English-teacher creators, 1–2 posts | $50–100 |
| Free users' first-month minutes (about $1 per sign-up) | $100–200 |
| Hosting | $10–20 |

If first-month free minutes push past the $400 budget, cut ads first or drop month one to 30 minutes.

Free channels, automated with AI:

- **Daily faceless shorts** (TikTok, YouTube Shorts, Instagram, LinkedIn): score demos, before/after clips, "words non-native speakers mispronounce in meetings".
- **Launch** on Product Hunt, Hacker News (Show HN) and AI tool directories.
- **Communities:** Reddit and Telegram learner groups, posts drafted with AI and reviewed by a person.
- **Referral:** a free Pro month when a referred friend pays.
- **Later:** a free no-signup pronunciation check page for search traffic. A slow burn, so after launch.

Move up to $800–1,500 a month only once a paying user costs less to win than about 4–6 months of their profit.

## Before launch

1. Real accounts (Google and email) replacing the shared password.
2. Stripe: Pro plan, top-ups, referral credit.
3. Usage metering in speaking minutes, free-plan limits, and cutting long recordings to the limit.
4. Privacy policy, recording consent and a delete-my-data option.
5. A production database in place of SQLite.
6. Optional: a cheaper way to transcribe the others' track.

Scoring only the user's own voice already works: the desktop app records the mic and the call audio as separate tracks, and uploads get a "which voice is yours?" picker.

## Fake-account protection (to build later)

One fake account can cost at most $2.70, once. These keep free minutes for real people:

1. Google sign-in, or email with verification, and block throwaway email domains.
2. A bot check on sign-up (Cloudflare Turnstile, free) and a limit on sign-ups per network per day.
3. One free allowance per device: the desktop app and browser carry an install ID, and a second free account on the same device starts with 0 minutes.
4. Voice match: if a new free account's voiceprint matches an existing account, it gets no new free minutes. Needs a line in the privacy policy.
5. A daily cap on total free spending as a safety switch, with an alert when it trips.
6. Referral rewards only when the referred friend pays.

## Next 6 months

| When | Focus |
| --- | --- |
| Month 1 | Accounts, Stripe, metering, free-plan limits |
| Month 2 | Launch on Product Hunt and HN, start daily shorts, ad tests at about $150 |
| Month 3 | Talk to the first 20 users, fix onboarding, add creator posts |
| Months 4–6 | Put more into whichever channel brings paying users cheapest; consider the next budget tier |

## Sources

- [ELSA Speak pricing (Capterra)](https://www.capterra.com/p/240698/ELSA-Speak/pricing/)
- [Speak app alternatives and prices](https://speakshark.com/blog/speak-app-alternatives-2026)
- [Yoodli pricing](https://yoodli.ai/pricing)
- [Poised pricing (OMR)](https://omr.com/en/reviews/product/poised/pricing)

Competitor prices are approximate and change often; check them before setting your own.
