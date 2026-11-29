-- The one built-in user that owns all data until accounts exist (BUILT_IN_USER_ID in src/lib/user.ts).
INSERT INTO "user" ("id", "name", "email", "email_verified") VALUES ('owner', 'Talk owner', 'owner@talk.invalid', false) ON CONFLICT ("id") DO NOTHING;
