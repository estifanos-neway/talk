import "server-only";
import Stripe from "stripe";

/**
 * The Stripe client and the things Talk keeps in Stripe: two prices, a customer portal setup and a webhook endpoint.
 * All of them are found by a fixed name (lookup key, metadata or URL) and created when missing, so the same code works
 * with test keys and live keys: switching to live is putting the live STRIPE_SECRET_KEY on the server (docs/billing.md).
 */

export const CATALOG = {
  pro: {
    lookupKey: "talk_pro_monthly",
    product: "Talk Pro",
    description: "150 speaking minutes every month",
    amount: 999,
    currency: "usd",
    recurring: { interval: "month" as const },
  },
  "top-up": {
    lookupKey: "talk_topup_75",
    product: "75 extra minutes",
    description: "75 more speaking minutes. They never expire.",
    amount: 500,
    currency: "usd",
    recurring: null,
  },
} as const;

export type Item = keyof typeof CATALOG;

/** The events Talk listens to. */
export const WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "invoice.paid",
  "invoice.payment_failed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "charge.refunded",
] as const;

export const WEBHOOK_PATH = "/api/stripe/webhook";

let client: Stripe | null = null;
let clientKey: string | null = null;
let override: Stripe | null = null;

/** Tests hand in a fake. */
export function setStripeForTests(fake: unknown) {
  override = fake as Stripe | null;
  prices.clear();
  portalConfig = null;
}

export const billingEnabled = () => Boolean(override || process.env.STRIPE_SECRET_KEY?.trim());

/** True with live keys. Test-mode customers are never reused in live mode and the other way round. */
export const liveMode = () => /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY?.trim() ?? "");

export function stripe(): Stripe {
  if (override) return override;
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set.");
  if (!client || clientKey !== key) {
    client = new Stripe(key, { maxNetworkRetries: 2, timeout: 20_000, appInfo: { name: "Talk" } });
    clientKey = key;
  }
  return client;
}

/** The site's public address, for Stripe's return links and the webhook. */
export function siteUrl(fallback?: string): string {
  const url = process.env.TALK_PUBLIC_URL || process.env.BETTER_AUTH_URL || fallback || "http://127.0.0.1:3000";
  return url.replace(/\/+$/, "");
}

const prices = new Map<string, string>();

/** The price id for an item, creating the product and price the first time (found again by lookup key). */
export async function priceFor(item: Item): Promise<string> {
  const c = CATALOG[item];
  const cacheKey = `${liveMode() ? "live" : "test"}:${c.lookupKey}`;
  const cached = prices.get(cacheKey);
  if (cached) return cached;
  const s = stripe();
  const found = await s.prices.list({ lookup_keys: [c.lookupKey], active: true, limit: 1 });
  let price = found.data[0];
  const right = price && price.unit_amount === c.amount && price.currency === c.currency && (c.recurring ? price.recurring?.interval === c.recurring.interval : !price.recurring);
  if (!right) {
    // Missing, or the amount changed in code: make a new price and move the lookup key to it.
    const product = price ? (typeof price.product === "string" ? price.product : price.product.id) : (await s.products.create({ name: c.product, description: c.description, metadata: { talk: item } })).id;
    price = await s.prices.create({
      product,
      unit_amount: c.amount,
      currency: c.currency,
      lookup_key: c.lookupKey,
      transfer_lookup_key: true,
      ...(c.recurring ? { recurring: { interval: c.recurring.interval } } : {}),
      metadata: { talk: item },
    });
  }
  prices.set(cacheKey, price.id);
  return price.id;
}

/** The testers' coupon: Pro free for three months. Found by its fixed id. */
export const TESTER_COUPON = { id: "talk_testers_3_months", months: 3 } as const;
/** Each code costs real money to serve (up to 450 speaking minutes a person), so one code never goes to more people. */
export const MAX_TESTERS_PER_CODE = 50;

/**
 * Makes a code that gives Pro free for three months, for `uses` new customers, until `expires`. Test mode only unless
 * `allowLive`: giving away Pro on the live account is the owner's decision (docs/billing.md).
 */
export async function createTesterCode(o: { code: string; uses: number; expires: Date; allowLive?: boolean }): Promise<string> {
  if (liveMode() && !o.allowLive) throw new Error("Stripe is live. Add --live to give away Pro for real.");
  if (!/^[A-Z0-9]{4,20}$/.test(o.code)) throw new Error("A code is 4 to 20 capital letters and digits.");
  if (!Number.isInteger(o.uses) || o.uses < 1 || o.uses > MAX_TESTERS_PER_CODE) throw new Error(`Uses must be 1 to ${MAX_TESTERS_PER_CODE}.`);
  if (!(o.expires.getTime() > Date.now())) throw new Error("The expiry date must be in the future.");
  const s = stripe();
  const found = await s.coupons.retrieve(TESTER_COUPON.id).catch((err: { code?: string }) => {
    if (err.code === "resource_missing") return null;
    throw err;
  });
  if (!found) {
    const price = await s.prices.retrieve(await priceFor("pro"));
    await s.coupons.create({
      id: TESTER_COUPON.id,
      name: "Pro free for 3 months",
      percent_off: 100,
      duration: "repeating",
      duration_in_months: TESTER_COUPON.months,
      applies_to: { products: [typeof price.product === "string" ? price.product : price.product.id] },
    });
  }
  const made = await s.promotionCodes.create({
    promotion: { type: "coupon", coupon: TESTER_COUPON.id },
    code: o.code,
    max_redemptions: o.uses,
    expires_at: Math.floor(o.expires.getTime() / 1000),
    restrictions: { first_time_transaction: true },
  });
  return made.code;
}

let portalConfig: string | null = null;

/** The customer portal setup: change card, see invoices, update email, cancel at the end of the period. */
export async function portalConfiguration(): Promise<string> {
  if (portalConfig) return portalConfig;
  const s = stripe();
  const list = await s.billingPortal.configurations.list({ active: true, limit: 100 });
  const mine = list.data.find((c) => c.metadata?.talk === "portal-v1");
  if (mine) return (portalConfig = mine.id);
  const base = siteUrl();
  const https = base.startsWith("https://");
  const created = await s.billingPortal.configurations.create({
    name: "Talk",
    business_profile: { headline: "Talk: your plan and payments", ...(https ? { privacy_policy_url: `${base}/privacy`, terms_of_service_url: `${base}/terms` } : {}) },
    features: {
      customer_update: { enabled: true, allowed_updates: ["email"] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: {
        enabled: true,
        mode: "at_period_end",
        proration_behavior: "none",
        cancellation_reason: { enabled: true, options: ["too_expensive", "unused", "missing_features", "other"] },
      },
    },
    default_return_url: `${base}/plan`,
    metadata: { talk: "portal-v1" },
  });
  return (portalConfig = created.id);
}

/**
 * Makes sure Stripe sends this site's events: one webhook endpoint at <site>/api/stripe/webhook with Talk's events.
 * Only for a public https address. Returns what it did, for the log.
 */
export async function ensureWebhookEndpoint(): Promise<string> {
  const base = siteUrl();
  if (!base.startsWith("https://")) return `skipped: ${base} is not a public https address`;
  const url = base + WEBHOOK_PATH;
  const s = stripe();
  const list = await s.webhookEndpoints.list({ limit: 100 });
  const existing = list.data.find((w) => w.url === url);
  const wanted = [...WEBHOOK_EVENTS].sort();
  if (existing) {
    const has = [...existing.enabled_events].sort();
    if (existing.status === "enabled" && has.join() === wanted.join()) return `ok: ${url}`;
    await s.webhookEndpoints.update(existing.id, { enabled_events: [...WEBHOOK_EVENTS], disabled: false });
    return `updated: ${url}`;
  }
  await s.webhookEndpoints.create({ url, enabled_events: [...WEBHOOK_EVENTS], description: "Talk", metadata: { talk: "webhook-v1" } });
  return `created: ${url}`;
}

/** Everything Talk needs in Stripe, created when missing. Safe to run any number of times. */
export async function ensureStripeSetup(): Promise<string[]> {
  const done: string[] = [];
  for (const item of Object.keys(CATALOG) as Item[]) done.push(`price ${item}: ${await priceFor(item)}`);
  done.push(`portal: ${await portalConfiguration()}`);
  done.push(`webhook ${await ensureWebhookEndpoint()}`);
  return done;
}
