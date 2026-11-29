CREATE TABLE "app_errors" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app_errors_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"method" text,
	"path" text,
	"kind" text,
	"message" text NOT NULL,
	"digest" text,
	"stack" text
);
--> statement-breakpoint
CREATE INDEX "app_errors_at" ON "app_errors" USING btree ("at");