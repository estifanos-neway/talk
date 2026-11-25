/**
 * What the admin dashboard shows as "Not connected yet": each entry names what the app has to start recording before
 * that number can be filled in. When one is built, remove it here and wire the real number in its place.
 */
export const NEEDS = {
  accounts: "Needs accounts switched on (the multi-user branch and its migration).",
  visits: "Needs a visit log: one 'opened the app' mark per person per day.",
  signIns: "Needs a sign-in log: each sign-in with its time and device.",
  failedSignIns: "Needs the sign-in log to keep failed attempts too.",
  serverErrors: "Needs server errors written to a log the dashboard can read.",
  processingTime: "Needs each recording's analysis start and finish times.",
  backups: "Needs off-server backups, recording when each one ran.",
  uptime: "Needs an uptime check that pings the site every few minutes.",
  alerts: "Needs alert rules (daily spend, failures) and a way to reach your phone.",
  screens: "Needs the visit log to record which screens people open.",
  revenue: "Needs plans and payments (Stripe).",
  plans: "Needs plans (free or Pro) on each account.",
  audio: "Needs a private admin route that streams another account's clips.",
  devices: "Needs the sign-in log to record each device and browser.",
} as const;
