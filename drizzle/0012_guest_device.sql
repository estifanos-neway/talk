ALTER TABLE "speech_usage" ADD COLUMN "device" text;--> statement-breakpoint
CREATE INDEX "speech_usage_guest_device" ON "speech_usage" USING btree ("device") WHERE "speech_usage"."guest";