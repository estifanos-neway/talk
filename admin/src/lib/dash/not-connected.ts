/**
 * What the admin dashboard shows as "Not connected yet": each entry names what the app has to start recording before
 * that number can be filled in. When one is built, remove it here and wire the real number in its place.
 */
export const NEEDS = {
  visits: "Needs a visit log: one 'opened the app' mark per person per day.",
  serverErrors: "Needs the site's request errors written to a log the dashboard can read. Worker errors are shown already.",
  serverState: "Needs the server's state folder (/var/lib/talk) mounted read-only into the dashboard (TALK_SERVER_STATE_DIR).",
  alerts: "Needs alert rules (daily spend, failures) and a way to reach your phone.",
  screens: "Needs the visit log to record which screens people open.",
  revenue: "Needs plans and payments (Stripe).",
  plans: "Needs plans (free or Pro) on each account.",
  audio: "Needs a private admin route that streams another account's clips.",
} as const;
