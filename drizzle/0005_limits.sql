CREATE TABLE "billing_plan" (
	"user_id" text PRIMARY KEY NOT NULL,
	"plan" text DEFAULT 'free' NOT NULL,
	"period_start" timestamp with time zone,
	"period_end" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "limit_alerts" (
	"period" text NOT NULL,
	"kind" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"spent" real NOT NULL,
	"cap" real NOT NULL,
	CONSTRAINT "limit_alerts_period_kind_pk" PRIMARY KEY("period","kind")
);
--> statement-breakpoint
CREATE TABLE "minute_credits" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "minute_credits_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"seconds" integer NOT NULL,
	"source" text NOT NULL,
	"ref" text
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "rate_limits_key_window_start_pk" PRIMARY KEY("key","window_start")
);
--> statement-breakpoint
CREATE TABLE "speech_usage" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "speech_usage_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"kind" text NOT NULL,
	"ref" text NOT NULL,
	"seconds" real NOT NULL,
	"from_credits" real DEFAULT 0 NOT NULL,
	"guest" boolean DEFAULT false NOT NULL,
	"network" text
);
--> statement-breakpoint
ALTER TABLE "billing_plan" ADD CONSTRAINT "billing_plan_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "minute_credits" ADD CONSTRAINT "minute_credits_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "speech_usage" ADD CONSTRAINT "speech_usage_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "minute_credits_user" ON "minute_credits" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "minute_credits_ref" ON "minute_credits" USING btree ("ref");--> statement-breakpoint
CREATE INDEX "rate_limits_window" ON "rate_limits" USING btree ("window_start");--> statement-breakpoint
CREATE UNIQUE INDEX "speech_usage_ref" ON "speech_usage" USING btree ("kind","ref");--> statement-breakpoint
CREATE INDEX "speech_usage_user_at" ON "speech_usage" USING btree ("user_id","at");--> statement-breakpoint
CREATE INDEX "speech_usage_guest_network" ON "speech_usage" USING btree ("network","at") WHERE "speech_usage"."guest";--> statement-breakpoint
CREATE VIEW "public"."account_usage" AS (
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
);