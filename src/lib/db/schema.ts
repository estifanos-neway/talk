import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, jsonb, pgTable, pgView, primaryKey, real, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

/**
 * Talk's tables. Every table that holds a person's data has `user_id`, and every query filters by it.
 * Changing anything here needs a new migration: `npm run db:generate -- --name <what>`, then commit the SQL in drizzle/.
 * Other threads add their own tables in their own migration files.
 */

const at = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const userId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

/**
 * People. Shaped like Better Auth's `user` table so accounts can extend it (sessions, logins, guests) in their own
 * migration. Until accounts land there is one built-in user (BUILT_IN_USER_ID), created by the first migration.
 */
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: at("created_at").notNull().defaultNow(),
  updatedAt: at("updated_at").notNull().defaultNow(),
  /** A visitor without an account (Better Auth's anonymous plugin). Their data moves into the account they create. */
  isAnonymous: boolean("is_anonymous").notNull().default(false),
  /** A test account (release proof, load tests). Kept out of the admin dashboard's numbers. */
  isTest: boolean("is_test").notNull().default(false),
});

/**
 * Where someone came from: the label on the link they opened before they started (src/lib/signup-source.ts). One row
 * per person who came through a labelled link, written when their guest or account is made. The admin dashboard counts
 * sign-ups and first recordings per label. Names a channel and a post, never a person.
 */
export const signupSources = pgTable("signup_sources", {
  userId: userId().primaryKey(),
  source: text("source").notNull(),
  medium: text("medium"),
  campaign: text("campaign"),
  content: text("content"),
  at: at("at").notNull().defaultNow(),
});

/**
 * "Email me when it's open" (src/lib/limits/reopen.ts): someone who came while free recordings were paused. One row per
 * person, deleted as their one email is sent.
 */
export const reopenNotes = pgTable("reopen_notes", {
  userId: userId().primaryKey(),
  email: text("email").notNull(),
  at: at("at").notNull().defaultNow(),
});

/** Recordings (meetings, dictation, practice, uploads) and their analysis. */
export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    createdAt: at("created_at").notNull(),
    source: text("source").notNull(),
    topic: text("topic"),
    status: text("status").notNull(),
    error: text("error"),
    durationSec: real("duration_sec"),
    report: jsonb("report"),
    /** Uploaded recordings waiting for the user to pick their voice: the speakers and the voiceprint's guess. */
    pending: jsonb("pending"),
    /** The user marked it Keep: the clean-up job leaves its clips and transcript alone (src/lib/legal/retention.ts). */
    keep: boolean("keep").notNull().default(false),
    /** The desktop app's upload it came from (a hash of the file), so the same one sent twice is kept once (TAL-82). */
    uploadKey: text("upload_key"),
  },
  (t) => [index("sessions_user_created").on(t.userId, t.createdAt), uniqueIndex("sessions_user_upload").on(t.userId, t.uploadKey)],
);

/** Which lessons the user has finished. A lesson is identified by its session and position. */
export const lessonProgress = pgTable(
  "lesson_progress",
  {
    userId: userId(),
    sessionId: text("session_id").notNull(),
    lessonIndex: integer("lesson_index").notNull(),
    status: text("status").notNull(),
    updatedAt: at("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.sessionId, t.lessonIndex] })],
);

/** Read-aloud practice attempts. */
export const drills = pgTable(
  "drills",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    createdAt: at("created_at").notNull(),
    sessionId: text("session_id"),
    lessonIndex: integer("lesson_index"),
    text: text("text").notNull(),
    score: real("score").notNull(),
    result: jsonb("result").notNull(),
  },
  (t) => [index("drills_user_created").on(t.userId, t.createdAt)],
);

/** Small facts per user, e.g. preferences or when the desktop app last checked in. */
export const appState = pgTable(
  "app_state",
  {
    userId: userId(),
    key: text("key").notNull(),
    value: text("value").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

/** The user's voice fingerprint, learned from their own recordings (one row per user). */
export const voiceProfile = pgTable("voice_profile", {
  userId: userId().primaryKey(),
  embedding: jsonb("embedding").$type<number[]>().notNull(),
  recordings: integer("recordings").notNull(),
  updatedAt: at("updated_at").notNull(),
});

/**
 * Evidence per skill from each recording (see src/lib/curriculum/evidence.ts). Derived from the stored reports, so it
 * can be wiped and rebuilt whenever the rules change (extractor_version).
 */
export const observations = pgTable(
  "observations",
  {
    userId: userId(),
    sessionId: text("session_id").notNull(),
    skill: text("skill").notNull(),
    at: at("at").notNull(),
    source: text("source").notNull(),
    opportunities: real("opportunities"),
    errors: real("errors"),
    score: real("score"),
    weight: real("weight").notNull(),
    examples: jsonb("examples").notNull(),
    extractorVersion: integer("extractor_version").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.sessionId, t.skill] }), index("observations_user_at").on(t.userId, t.at)],
);

/** Each version of the user's path (see src/lib/curriculum/planner.ts). Newest = highest version. */
export const plans = pgTable(
  "plans",
  {
    userId: userId(),
    version: integer("version").notNull(),
    createdAt: at("created_at").notNull(),
    plan: jsonb("plan").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.version] })],
);

/** The exercises for a chapter, generated once from the user's recordings (see src/lib/curriculum/content.ts). */
export const chapterContent = pgTable(
  "chapter_content",
  {
    userId: userId(),
    chapterId: text("chapter_id").notNull(),
    createdAt: at("created_at").notNull(),
    content: jsonb("content").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.chapterId] })],
);

/**
 * Every paid call (AI, speech, voice examples) with what it cost, for keeping track of spending. The user is kept
 * as null when their account is deleted, so spending totals stay right without keeping anything about them.
 */
export const usageEvents = pgTable(
  "usage_events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    at: at("at").notNull(),
    activity: text("activity").notNull(),
    service: text("service").notNull(),
    purpose: text("purpose"),
    units: jsonb("units").$type<Record<string, number>>().notNull(),
    cost: real("cost").notNull(),
    sessionId: text("session_id"),
  },
  (t) => [index("usage_events_at").on(t.at), index("usage_events_user_at").on(t.userId, t.at)],
);

/** Steps finished in path chapters. */
export const stepProgress = pgTable(
  "step_progress",
  {
    userId: userId(),
    chapterId: text("chapter_id").notNull(),
    stepIndex: integer("step_index").notNull(),
    status: text("status").notNull(),
    result: jsonb("result"),
    updatedAt: at("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.chapterId, t.stepIndex] })],
);

/**
 * Every scored try at a spoken chapter step. The one the user moved on with is "kept": it's shown on the step and
 * joins the learner model as practice evidence (see src/lib/curriculum/judge.ts).
 */
export const chapterAttempts = pgTable(
  "chapter_attempts",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    chapterId: text("chapter_id").notNull(),
    stepIndex: integer("step_index").notNull(),
    skill: text("skill").notNull(),
    at: at("at").notNull(),
    ok: boolean("ok").notNull(),
    kept: boolean("kept").notNull().default(false),
    seconds: real("seconds").notNull(),
    opportunities: real("opportunities"),
    errors: real("errors"),
    score: real("score"),
    result: jsonb("result").notNull(),
    /** Free speech only: the transcript and word scores. */
    speech: jsonb("speech"),
    /** Once kept: a short analysis of the whole answer, so the take also counts for the user's other skills. */
    report: jsonb("report"),
  },
  (t) => [
    index("chapter_attempts_user_step").on(t.userId, t.chapterId, t.stepIndex),
    index("chapter_attempts_user_kept").on(t.userId, t.at).where(sql`${t.kept}`),
  ],
);

/** Moments the user practised on their own (listen, change, say it again). */
export const momentPractice = pgTable(
  "moment_practice",
  {
    userId: userId(),
    sessionId: text("session_id").notNull(),
    momentIndex: integer("moment_index").notNull(),
    at: at("at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.sessionId, t.momentIndex] }), check("moment_index_not_negative", sql`${t.momentIndex} >= 0`)],
);

/*
 * Accounts (Better Auth, see src/lib/accounts/auth.ts). The table names start with auth_ so they don't read like the
 * recordings table above; Better Auth knows them as session, account and verification.
 */

/** Signed-in browsers. */
export const authSession = pgTable(
  "auth_session",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    token: text("token").notNull().unique(),
    expiresAt: at("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: at("created_at").notNull().defaultNow(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [index("auth_session_user").on(t.userId)],
);

/** Ways to sign in to a user: a password ("credential") or Google. */
export const authAccount = pgTable(
  "auth_account",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: at("access_token_expires_at"),
    refreshTokenExpiresAt: at("refresh_token_expires_at"),
    scope: text("scope"),
    /** Hashed (scrypt) by Better Auth. */
    password: text("password"),
    createdAt: at("created_at").notNull().defaultNow(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [index("auth_account_user").on(t.userId), uniqueIndex("auth_account_provider").on(t.providerId, t.accountId)],
);

/** Short-lived codes: email checks, password resets, and the desktop app's one-time sign-in codes. */
export const authVerification = pgTable(
  "auth_verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: at("expires_at").notNull(),
    createdAt: at("created_at").notNull().defaultNow(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [index("auth_verification_identifier").on(t.identifier)],
);

/** The desktop app's keys, one per connected computer. Only a hash is stored; the key is shown to the app once. */
export const desktopKeys = pgTable(
  "desktop_keys",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    label: text("label").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: at("created_at").notNull().defaultNow(),
    lastUsedAt: at("last_used_at"),
  },
  (t) => [index("desktop_keys_user").on(t.userId)],
);

/**
 * Sign-in attempts, for the admin dashboard and for spotting abuse. Kept as long as logs (LEGAL logDays), then pruned.
 * Holds the account id when one matched, never the email typed or the password.
 */
export const signInEvents = pgTable(
  "sign_in_events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    at: at("at").notNull().defaultNow(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    /** password, google, desktop, sign-up, reset. */
    method: text("method").notNull(),
    /** ok, failed, blocked (rate limit or bot check), unverified (email not checked yet). */
    outcome: text("outcome").notNull(),
    ip: text("ip"),
  },
  (t) => [index("sign_in_events_at").on(t.at), index("sign_in_events_user_at").on(t.userId, t.at)],
);

/**
 * Every piece of background analysis (see src/lib/jobs/): what it is, where it stands, and when it was queued, started
 * and finished. The queue itself is pg-boss (schema `pgboss`); this table is what the site and the admin dashboard
 * read: the learner's place in line, the honest wait, the stage, and a failure reason a learner can read.
 */
export const analysisJobs = pgTable(
  "analysis_jobs",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    /** "recording" (two-track or practice), "upload" (one track, split by speaker), "speaker" (after the voice choice), "attempt" (a kept chapter answer). */
    kind: text("kind").notNull(),
    /** The pg-boss queue it runs on: "analysis" (one at a time on the shared server) or "light" (short AI calls). */
    queue: text("queue").notNull(),
    sessionId: text("session_id"),
    attemptId: text("attempt_id"),
    /** "queued", "running", "retrying", "paused", "done" or "failed". */
    status: text("status").notNull(),
    /** While running: "sounds", "words" or "moments" (what the "Checking your recording" screen shows). */
    stage: text("stage"),
    /** The rough shape of the learner's voice (bar heights, no audio), for the waiting screen. */
    peaks: jsonb("peaks").$type<number[]>(),
    /** What the job needs besides audio: source, topic, the chosen speaker... */
    input: jsonb("input").notNull(),
    /** Seconds of audio to analyse, for estimating the wait. */
    audioSec: real("audio_sec").notNull().default(0),
    attempts: integer("attempts").notNull().default(0),
    /** Why it failed, in words a learner can read (shown on the recording). */
    error: text("error"),
    /** The technical error behind a failure or retry, for the admin dashboard. Never shown to learners. */
    detail: text("detail"),
    /**
     * When it joined the line. For a call recording this is an hour after it arrived (meetingHoldSec): until then it
     * is "held", its owner can remove it, and it doesn't count as waiting.
     */
    queuedAt: at("queued_at").notNull(),
    startedAt: at("started_at"),
    finishedAt: at("finished_at"),
  },
  (t) => [
    index("analysis_jobs_waiting").on(t.queue, t.queuedAt).where(sql`${t.status} in ('queued', 'running', 'retrying')`),
    index("analysis_jobs_user_session").on(t.userId, t.sessionId),
    index("analysis_jobs_finished").on(t.finishedAt),
  ],
);

/*
 * Plans and limits (see src/lib/limits/ and docs/limits.md). Free accounts get 60 speaking minutes in their first
 * month, then 15 a month; Pro gets 150 a billing period; top-ups add minutes that never run out. Speaking minutes are
 * minutes of the learner's own voice sent for scoring, after silences are cut.
 */

/**
 * The plan a person pays for. No row means the free plan. Stripe (TAL-17) writes it; the period is Stripe's billing
 * period, and the plan counts as Pro only while the period lasts.
 */
export const billingPlan = pgTable("billing_plan", {
  userId: userId().primaryKey(),
  /** "free" or "pro". */
  plan: text("plan").notNull().default("free"),
  periodStart: at("period_start"),
  periodEnd: at("period_end"),
  updatedAt: at("updated_at").notNull().defaultNow(),
  /** Stripe's subscription behind Pro (TAL-17), its status ("active", "past_due", "canceled"...) and whether it ends
   * at the end of the paid period. Pro counts only from paid periods; these say why and what comes next. */
  subscriptionId: text("subscription_id"),
  status: text("status"),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
});

/** The Stripe customer that holds a person's card and payments. One per account; guests never get one. */
export const billingCustomers = pgTable("billing_customers", {
  userId: userId().primaryKey(),
  customerId: text("customer_id").notNull().unique(),
  livemode: boolean("livemode").notNull().default(false),
  createdAt: at("created_at").notNull().defaultNow(),
});

/**
 * Money in: one row per Pro invoice (id = Stripe invoice id) or top-up (id = Checkout session id), written by the
 * Stripe webhook. Amounts in the currency's smallest unit (cents). Removed with the account; Stripe keeps its own
 * records. The admin dashboard reads it for revenue.
 */
export const payments = pgTable(
  "payments",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    /** "pro" or "top-up". */
    kind: text("kind").notNull(),
    /** "paid", "failed", "refunded" or "partly-refunded". */
    status: text("status").notNull(),
    amount: integer("amount").notNull(),
    refunded: integer("refunded").notNull().default(0),
    currency: text("currency").notNull(),
    paymentIntent: text("payment_intent"),
    livemode: boolean("livemode").notNull().default(false),
    /** For Pro: the paid period. */
    periodStart: at("period_start"),
    periodEnd: at("period_end"),
    at: at("at").notNull().defaultNow(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [index("payments_user").on(t.userId), uniqueIndex("payments_intent").on(t.paymentIntent), index("payments_at").on(t.at)],
);

/** Extra minutes bought as a top-up (or given by hand). They don't expire; they are used after the plan's minutes. */
export const minuteCredits = pgTable(
  "minute_credits",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    userId: userId(),
    at: at("at").notNull().defaultNow(),
    seconds: integer("seconds").notNull(),
    /** "top-up", "gift"... */
    source: text("source").notNull(),
    /** Where it came from (a Stripe payment id), so the same purchase is never added twice. */
    ref: text("ref"),
  },
  (t) => [index("minute_credits_user").on(t.userId), uniqueIndex("minute_credits_ref").on(t.ref)],
);

/**
 * Speaking minutes used: one row per analysed recording, practice sentence or chapter try, written once its scoring
 * worked. `fromCredits` is the part paid from top-up minutes. Guests' rows carry a one-way hash of their network (and,
 * in the phone apps, of the phone's ID) so free minutes without an account can't be claimed again and again from one
 * place or by installing the app again.
 */
export const speechUsage = pgTable(
  "speech_usage",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    userId: userId(),
    at: at("at").notNull().defaultNow(),
    /** "recording", "drill", "attempt" or "accent". */
    kind: text("kind").notNull(),
    /** The recording, drill or attempt id. */
    ref: text("ref").notNull(),
    seconds: real("seconds").notNull(),
    fromCredits: real("from_credits").notNull().default(0),
    /** True when it was used without an account. Stays true after the guest's data moves into an account. */
    guest: boolean("guest").notNull().default(false),
    network: text("network"),
    /** Phone apps only: a one-way hash of the phone's ID (src/lib/limits/meter.ts). */
    device: text("device"),
  },
  (t) => [
    uniqueIndex("speech_usage_ref").on(t.kind, t.ref),
    index("speech_usage_user_at").on(t.userId, t.at),
    index("speech_usage_guest_network").on(t.network, t.at).where(sql`${t.guest}`),
    index("speech_usage_guest_device").on(t.device).where(sql`${t.guest}`),
  ],
);

/** Request counters for rate limits: one row per key and time window. Old windows are pruned as new ones start. */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: at("window_start").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] }), index("rate_limits_window").on(t.windowStart)],
);

/**
 * Spending warnings (a daily cap nearly reached, a provider's monthly limit close), at most one of each kind per
 * period. The health page names today's, so the server agent and the admin dashboard see them.
 */
export const limitAlerts = pgTable(
  "limit_alerts",
  {
    /** The day (or month, for provider limits) it is about, e.g. "2026-11-29" or "2026-11". */
    period: text("period").notNull(),
    kind: text("kind").notNull(),
    at: at("at").notNull().defaultNow(),
    spent: real("spent").notNull(),
    cap: real("cap").notNull(),
  },
  (t) => [primaryKey({ columns: [t.period, t.kind] })],
);

/**
 * Minutes and spending per account, for the admin dashboard (TAL-16): one row per person with their plan, speaking
 * minutes and cost today (UTC) and over the last 30 days, and top-up minutes left. Read-only; no words, no emails
 * beyond the account's own.
 */
export const accountUsage = pgView("account_usage", {
  userId: text("user_id").notNull(),
  email: text("email").notNull(),
  isAnonymous: boolean("is_anonymous").notNull(),
  createdAt: at("created_at").notNull(),
  plan: text("plan").notNull(),
  speechMinToday: real("speech_min_today").notNull(),
  speechMin30d: real("speech_min_30d").notNull(),
  spendToday: real("spend_today").notNull(),
  spend30d: real("spend_30d").notNull(),
  creditsMinLeft: real("credits_min_left").notNull(),
}).as(sql`
  select u.id as user_id, u.email, u.is_anonymous, u.created_at,
         case when u.is_anonymous then 'guest' when p.plan = 'pro' and p.period_end > now() then 'pro' else 'free' end as plan,
         coalesce(s.today, 0) / 60 as speech_min_today,
         coalesce(s.month, 0) / 60 as speech_min_30d,
         coalesce(e.today, 0) as spend_today,
         coalesce(e.month, 0) as spend_30d,
         greatest(coalesce(c.bought, 0) - coalesce(s.from_credits, 0), 0) / 60 as credits_min_left
    from "user" u
    left join billing_plan p on p.user_id = u.id
    left join (
      select user_id,
             sum(seconds) filter (where at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc') as today,
             sum(seconds) filter (where at >= now() - interval '30 days') as month,
             sum(from_credits) as from_credits
        from speech_usage group by user_id
    ) s on s.user_id = u.id
    left join (
      select user_id,
             sum(cost) filter (where at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc') as today,
             sum(cost) filter (where at >= now() - interval '30 days') as month
        from usage_events where at >= now() - interval '30 days' group by user_id
    ) e on e.user_id = u.id
    left join (select user_id, sum(seconds) as bought from minute_credits group by user_id) c on c.user_id = u.id
`);

/**
 * What a person agreed to, with the policy version and the date (src/lib/legal/consent.ts). One row per agreement:
 * a new policy version adds a row, and the person counts as agreed only when a row has the current version.
 * Withdrawing removes the rows of that kind. Moves with a guest's data into their account.
 */
export const consents = pgTable(
  "consents",
  {
    userId: userId(),
    /** "recording": the step before the first recording on the web or phone. */
    kind: text("kind").notNull(),
    policyVersion: text("policy_version").notNull(),
    agreedAt: at("agreed_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind, t.policyVersion] })],
);

/**
 * Minutes of practice towards the daily goal (see src/lib/goal/daily.ts): one row per lesson step finished, with the
 * minutes that step is worth on the path. Recorded talks count straight from `sessions`, so they have no rows here.
 * `ref` names what earned it (`step:<chapter>:<index>:<day>`), so a step saved twice on one day counts once.
 */
export const practiceLog = pgTable(
  "practice_log",
  {
    userId: userId(),
    ref: text("ref").notNull(),
    at: at("at").notNull(),
    minutes: real("minutes").notNull(),
    kind: text("kind").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.ref] }), index("practice_log_user_at").on(t.userId, t.at)],
);

/**
 * The daily reminder (src/lib/reminders/): whether it's on, the learner's local time for it, and how it arrives.
 * At most one a day: `last_sent_day` is claimed before sending. `last_note_day` does the same for the short "goal
 * done" note. `token` is the secret in the email's unsubscribe link, so turning it off works without signing in.
 */
export const reminders = pgTable("reminders", {
  userId: userId().primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  /** Minutes after the learner's local midnight (time zone in app_state `time_zone`). */
  minuteOfDay: integer("minute_of_day").notNull(),
  /** "push" (a notification on the devices in push_subscriptions) or "email". */
  channel: text("channel").notNull(),
  token: text("token").notNull().unique(),
  lastSentDay: text("last_sent_day"),
  lastNoteDay: text("last_note_day"),
  /** Reminders sent so far, so the wording changes from one day to the next. */
  sent: integer("sent").notNull().default(0),
  updatedAt: at("updated_at").notNull().defaultNow(),
});

/**
 * Browsers that may show the reminder as a notification (Web Push). One row per browser; a browser that signs in to
 * another account moves to it. Rows the push service reports as gone (404/410) are deleted when a send finds out.
 */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    endpoint: text("endpoint").primaryKey(),
    userId: userId(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [index("push_subscriptions_user").on(t.userId)],
);

/**
 * Errors from the site itself (pages, API routes, server actions), written by `onRequestError` in
 * src/instrumentation.ts and shown on the admin dashboard (Health, Errors). Paths are stored without their query
 * string; no request bodies or headers are kept. Rows older than 30 days are removed by the retention job.
 */
export const appErrors = pgTable(
  "app_errors",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    at: at("at").notNull().defaultNow(),
    method: text("method"),
    path: text("path"),
    /** "render", "route", "action" or "proxy", from Next.js. */
    kind: text("kind"),
    message: text("message").notNull(),
    /** Next.js's digest for the error, to match it with the server log. */
    digest: text("digest"),
    stack: text("stack"),
  },
  (t) => [index("app_errors_at").on(t.at)],
);
