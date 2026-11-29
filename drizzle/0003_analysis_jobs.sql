CREATE TABLE "analysis_jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"queue" text NOT NULL,
	"session_id" text,
	"attempt_id" text,
	"status" text NOT NULL,
	"stage" text,
	"peaks" jsonb,
	"input" jsonb NOT NULL,
	"audio_sec" real DEFAULT 0 NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"error" text,
	"detail" text,
	"queued_at" timestamp with time zone NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "analysis_jobs" ADD CONSTRAINT "analysis_jobs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "analysis_jobs_waiting" ON "analysis_jobs" USING btree ("queue","queued_at") WHERE "analysis_jobs"."status" in ('queued', 'running', 'retrying');--> statement-breakpoint
CREATE INDEX "analysis_jobs_user_session" ON "analysis_jobs" USING btree ("user_id","session_id");--> statement-breakpoint
CREATE INDEX "analysis_jobs_finished" ON "analysis_jobs" USING btree ("finished_at");