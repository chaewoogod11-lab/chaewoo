CREATE TABLE "analytics_event" (
	"id" text PRIMARY KEY NOT NULL,
	"event_name" text NOT NULL,
	"user_id" text,
	"route" text,
	"properties" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "analytics_event_name_check" CHECK ("analytics_event"."event_name" in ('landing_cta_selected', 'signup_started', 'signup_completed', 'onboarding_step_completed', 'profile_submitted', 'profile_approved', 'introduction_viewed', 'introduction_accepted', 'introduction_declined', 'contact_consent_completed', 'payment_initiated', 'own_payment_verified', 'connection_completed', 'feedback_submitted'))
);
--> statement-breakpoint
CREATE TABLE "demo_otp_delivery" (
	"id" text PRIMARY KEY NOT NULL,
	"phone_last_four" text NOT NULL,
	"code" text NOT NULL,
	"purpose" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "demo_otp_delivery_phone_suffix_check" CHECK ("demo_otp_delivery"."phone_last_four" ~ '^[0-9]{4}$'),
	CONSTRAINT "demo_otp_delivery_code_check" CHECK ("demo_otp_delivery"."code" ~ '^[0-9]{6}$'),
	CONSTRAINT "demo_otp_delivery_purpose_check" CHECK ("demo_otp_delivery"."purpose" in ('phone-verification', 'password-reset'))
);
--> statement-breakpoint
CREATE TABLE "founder_review_item" (
	"id" text PRIMARY KEY NOT NULL,
	"route" text NOT NULL,
	"role" text NOT NULL,
	"scenario" text NOT NULL,
	"category" text NOT NULL,
	"observation" text NOT NULL,
	"desired_change" text DEFAULT '' NOT NULL,
	"priority" text NOT NULL,
	"screenshot_reference" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "founder_review_role_check" CHECK ("founder_review_item"."role" in ('public', 'member', 'operator', 'admin')),
	CONSTRAINT "founder_review_category_check" CHECK ("founder_review_item"."category" in ('copy', 'visual_design', 'flow', 'profile_question', 'matching_rule', 'privacy_notice', 'payment', 'admin_tool', 'bug', 'idea')),
	CONSTRAINT "founder_review_priority_check" CHECK ("founder_review_item"."priority" in ('critical', 'high', 'medium', 'low')),
	CONSTRAINT "founder_review_status_check" CHECK ("founder_review_item"."status" in ('open', 'decided', 'implemented', 'deferred')),
	CONSTRAINT "founder_review_route_length_check" CHECK (length("founder_review_item"."route") between 1 and 240),
	CONSTRAINT "founder_review_observation_length_check" CHECK (length("founder_review_item"."observation") between 5 and 3000)
);
--> statement-breakpoint
ALTER TABLE "analytics_event" ADD CONSTRAINT "analytics_event_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "founder_review_item" ADD CONSTRAINT "founder_review_item_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "analytics_event_name_time_idx" ON "analytics_event" USING btree ("event_name","occurred_at");--> statement-breakpoint
CREATE INDEX "analytics_event_user_time_idx" ON "analytics_event" USING btree ("user_id","occurred_at");--> statement-breakpoint
CREATE INDEX "demo_otp_delivery_created_idx" ON "demo_otp_delivery" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "founder_review_priority_status_idx" ON "founder_review_item" USING btree ("priority","status","created_at");--> statement-breakpoint
CREATE INDEX "founder_review_category_idx" ON "founder_review_item" USING btree ("category","created_at");