# Payments (Stripe)

Pro and top-ups, paid through Stripe (Linear TAL-17). Code: `src/lib/billing/`. Tables: `billing_customers`,
`payments` and three columns on `billing_plan` (migration `drizzle/0009_billing.sql`). Plan sizes: `docs/limits.md`.

| What | Price | Stripe | What the account gets |
| --- | --- | --- | --- |
| Pro | $9.99 a month | subscription, price lookup key `talk_pro_monthly` | 150 speaking minutes per paid period |
| Top-up | $5 once | one payment, price lookup key `talk_topup_75` | 75 minutes that never expire (`minute_credits`) |

People without an account can't pay: they are asked to make a free account first.

## Where people pay

- **`/plan`**: minutes left, Get Pro, Add 75 minutes, Manage payments (Stripe's customer portal: card, receipts, cancel).
- **Form actions** `checkout` and `managePayments` in `src/app/plan/actions.ts`, for any page (the pricing page, TAL-35):
  `<form action={checkout}><input type="hidden" name="item" value="pro" /><input type="hidden" name="back" value="/pricing" />`.
- **JSON**: `POST /api/billing/checkout {item, back?}` and `POST /api/billing/portal {back?}` answer `{ url }` (signed-in
  browser or desktop key).
- After paying, Stripe sends the person to **`/plan/done`**, which applies the payment at once. A hidden `next` field
  (or `startCheckout(..., { next })`) adds `?next=<path>` so its button returns them to where they were.
- **`BuyButton`** (`src/components/buy-button.tsx`) wraps the checkout form for any page: cancel returns to
  `/pricing?from=<page>`, paying returns to the page.

## How the plan stays right

Stripe is the source of truth. `syncCustomer` reads the person's subscriptions and newest paid invoice from Stripe and
writes `billing_plan`. Every subscription webhook and `/plan/done` run it, so late, repeated or out-of-order events
still end in the right plan, and a payment raises the limit as soon as the person is back on the site.

| Event | Result |
| --- | --- |
| Pro paid (first month or renewal) | Pro for the paid period (`invoice.paid`), payment recorded |
| Renewal card fails | Pro is **not** extended; status `past_due`, `/plan` asks to update the card; Stripe retries and Pro comes back when a retry works. Recorded as a failed payment |
| Cancel (portal) | Pro to the end of the paid month, then free (`cancel_at_period_end`) |
| Full refund of a Pro payment | Pro ends now and the subscription is cancelled so it never charges again |
| Partial refund of Pro | Pro stays (a goodwill refund) |
| Top-up paid | +75 minutes once per payment (`minute_credits.ref` = PaymentIntent id) |
| Top-up refunded | The refunded share of its minutes is taken back (never more than all 75) |
| Account deleted | Call `cancelBilling(userId)` first: cancels any subscription now. Payments rows go with the account; Stripe keeps its own records |

Webhook: `POST /api/stripe/webhook`. With `STRIPE_WEBHOOK_SECRET` it checks Stripe's signature; without it, it
fetches each event from Stripe by id with our key (an event that isn't in our account is refused). Either way it is
safe to deliver an event twice.

## Setup and the live switch

Everything Talk needs in Stripe is found by a fixed name and created when missing (`ensureStripeSetup` in
`src/lib/billing/stripe.ts`): the two products and prices (by lookup key), the customer portal setup, and one
webhook endpoint at `<TALK_PUBLIC_URL or BETTER_AUTH_URL>/api/stripe/webhook`. The worker runs it when it starts, and
`node dist/worker.mjs --stripe-setup` runs it by hand. `TALK_STRIPE_AUTO_SETUP=0` turns the start-up run off.

| Setting | |
| --- | --- |
| `STRIPE_SECRET_KEY` | Required. A test key (`sk_test_`/`rk_test_`) or a live one (`sk_live_`/`rk_live_`). |
| `STRIPE_WEBHOOK_SECRET` | Optional. The endpoint's signing secret (Stripe dashboard, Developers, Webhooks); without it events are checked by fetching them. |
| `TALK_PUBLIC_URL` | Optional. The site's address for Stripe's links and the webhook; defaults to `BETTER_AUTH_URL`. |

**Going live (Estifanos, TAL-30):** put the live key on the server as `STRIPE_SECRET_KEY` (talk-secret refuses live
keys on purpose, so he does it himself) and restart the web and worker containers. The worker creates the live
prices, portal setup and webhook endpoint. Nothing else changes. Optionally copy the new endpoint's signing secret into
`STRIPE_WEBHOOK_SECRET`. Test-mode customers are never reused with live keys: each person gets a new live customer on
their first live payment.

## Codes for testers (Pro free for three months)

Pro's Checkout has a promotion code field. A tester's code takes 100% off for three months, and Checkout then asks for no
card. Each month they get the normal 150 minutes. When the free months end with no card added, the subscription is
cancelled by itself and they are back on the free plan (`endFreeMonths`); with a card, Pro renews at $9.99 as Checkout
said. Testers don't count in the dashboard's recurring revenue.

```bash
node dist/worker.mjs --tester-code TESTERS1 10 2027-03-01     # code, how many people, last day to use it
```

- Stripe settings: the coupon `talk_testers_3_months` is made when missing; only customers with no earlier payment can
  use a code; at most 50 people per code. To stop a code, deactivate it in Stripe (Product catalogue, Coupons).
- With live keys the command refuses unless `--live` is added. That is the owner's decision.
- **Codes don't cross from test to live.** Someone who uses a test-mode code loses Pro at the end of that month once the
  live key is in, because Talk no longer hears about their test subscription. Give codes to real testers after the switch.
- Every tester can use up to 450 minutes over the three months, and Pro is not paused when a provider's month is
  spent. Count that before choosing how many people a code is for.

## Testing

- `npm test`: the rules (`src/lib/billing/rules.ts`) and the whole flow against PostgreSQL with a fake Stripe
  (`test/unit/billing.test.ts`).
- `scripts/stripe-e2e.mjs`: the real thing in Stripe's test mode. Starts its own server on a scratch database, signs up
  an account, pays on Stripe's Checkout pages with test cards (headless Chromium), and checks Pro, a top-up, a declined
  card, the portal, cancelling, refunds and a failed renewal (Stripe test clock). Usage in the script's header.
- Test cards: `4242 4242 4242 4242` works, `4000 0000 0000 0002` is declined; any future date and CVC.

## Admin

The dashboard's Cost page shows revenue in the period (after refunds), margin, Pro accounts now (ending, card
failed), free accounts and monthly recurring revenue; each person's page shows their plan and payments. Until the
first live payment it counts test-mode payments and says so.
