-- The daily reminder is on by default for accounts (owner's decision, 2026-12-19, TAL-78): every real account
-- without a reminder setting gets one, by email at 19:00 in their time zone. Accounts that chose already keep it.
INSERT INTO "reminders" ("user_id", "enabled", "minute_of_day", "channel", "token", "updated_at")
SELECT u."id", true, 1140, 'email',
       replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
       now()
FROM "user" u
WHERE u."is_anonymous" = false
  AND u."is_test" = false
  AND u."email_verified" = true
  AND NOT EXISTS (SELECT 1 FROM "reminders" r WHERE r."user_id" = u."id");
