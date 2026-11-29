CREATE TABLE "app_state" (
	"user_id" text NOT NULL,
	"key" text NOT NULL,
	"value" text NOT NULL,
	CONSTRAINT "app_state_user_id_key_pk" PRIMARY KEY("user_id","key")
);
--> statement-breakpoint
CREATE TABLE "chapter_attempts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"chapter_id" text NOT NULL,
	"step_index" integer NOT NULL,
	"skill" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"ok" boolean NOT NULL,
	"kept" boolean DEFAULT false NOT NULL,
	"seconds" real NOT NULL,
	"opportunities" real,
	"errors" real,
	"score" real,
	"result" jsonb NOT NULL,
	"speech" jsonb,
	"report" jsonb
);
--> statement-breakpoint
CREATE TABLE "chapter_content" (
	"user_id" text NOT NULL,
	"chapter_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"content" jsonb NOT NULL,
	CONSTRAINT "chapter_content_user_id_chapter_id_pk" PRIMARY KEY("user_id","chapter_id")
);
--> statement-breakpoint
CREATE TABLE "drills" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"session_id" text,
	"lesson_index" integer,
	"text" text NOT NULL,
	"score" real NOT NULL,
	"result" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lesson_progress" (
	"user_id" text NOT NULL,
	"session_id" text NOT NULL,
	"lesson_index" integer NOT NULL,
	"status" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "lesson_progress_user_id_session_id_lesson_index_pk" PRIMARY KEY("user_id","session_id","lesson_index")
);
--> statement-breakpoint
CREATE TABLE "moment_practice" (
	"user_id" text NOT NULL,
	"session_id" text NOT NULL,
	"moment_index" integer NOT NULL,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "moment_practice_user_id_session_id_moment_index_pk" PRIMARY KEY("user_id","session_id","moment_index"),
	CONSTRAINT "moment_index_not_negative" CHECK ("moment_practice"."moment_index" >= 0)
);
--> statement-breakpoint
CREATE TABLE "observations" (
	"user_id" text NOT NULL,
	"session_id" text NOT NULL,
	"skill" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"source" text NOT NULL,
	"opportunities" real,
	"errors" real,
	"score" real,
	"weight" real NOT NULL,
	"examples" jsonb NOT NULL,
	"extractor_version" integer NOT NULL,
	CONSTRAINT "observations_user_id_session_id_skill_pk" PRIMARY KEY("user_id","session_id","skill")
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"user_id" text NOT NULL,
	"version" integer NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"plan" jsonb NOT NULL,
	CONSTRAINT "plans_user_id_version_pk" PRIMARY KEY("user_id","version")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"source" text NOT NULL,
	"topic" text,
	"status" text NOT NULL,
	"error" text,
	"duration_sec" real,
	"report" jsonb,
	"pending" jsonb
);
--> statement-breakpoint
CREATE TABLE "step_progress" (
	"user_id" text NOT NULL,
	"chapter_id" text NOT NULL,
	"step_index" integer NOT NULL,
	"status" text NOT NULL,
	"result" jsonb,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "step_progress_user_id_chapter_id_step_index_pk" PRIMARY KEY("user_id","chapter_id","step_index")
);
--> statement-breakpoint
CREATE TABLE "usage_events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "usage_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" text,
	"at" timestamp with time zone NOT NULL,
	"activity" text NOT NULL,
	"service" text NOT NULL,
	"purpose" text,
	"units" jsonb NOT NULL,
	"cost" real NOT NULL,
	"session_id" text
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "voice_profile" (
	"user_id" text PRIMARY KEY NOT NULL,
	"embedding" jsonb NOT NULL,
	"recordings" integer NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app_state" ADD CONSTRAINT "app_state_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapter_attempts" ADD CONSTRAINT "chapter_attempts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapter_content" ADD CONSTRAINT "chapter_content_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drills" ADD CONSTRAINT "drills_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moment_practice" ADD CONSTRAINT "moment_practice_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "observations" ADD CONSTRAINT "observations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "step_progress" ADD CONSTRAINT "step_progress_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_events" ADD CONSTRAINT "usage_events_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_profile" ADD CONSTRAINT "voice_profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chapter_attempts_user_step" ON "chapter_attempts" USING btree ("user_id","chapter_id","step_index");--> statement-breakpoint
CREATE INDEX "chapter_attempts_user_kept" ON "chapter_attempts" USING btree ("user_id","at") WHERE "chapter_attempts"."kept";--> statement-breakpoint
CREATE INDEX "drills_user_created" ON "drills" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "observations_user_at" ON "observations" USING btree ("user_id","at");--> statement-breakpoint
CREATE INDEX "sessions_user_created" ON "sessions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "usage_events_at" ON "usage_events" USING btree ("at");--> statement-breakpoint
CREATE INDEX "usage_events_user_at" ON "usage_events" USING btree ("user_id","at");