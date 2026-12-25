ALTER TABLE "sessions" ADD COLUMN "upload_key" text;--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_user_upload" ON "sessions" USING btree ("user_id","upload_key");