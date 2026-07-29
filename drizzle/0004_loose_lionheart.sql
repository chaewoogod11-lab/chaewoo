CREATE TABLE "connection_participant" (
	"connection_id" text NOT NULL,
	"member_profile_id" text NOT NULL,
	"user_id" text NOT NULL,
	"side" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "connection_participant_connection_id_member_profile_id_pk" PRIMARY KEY("connection_id","member_profile_id"),
	CONSTRAINT "connection_participant_side_check" CHECK ("connection_participant"."side" in ('a', 'b'))
);
--> statement-breakpoint
CREATE TABLE "contact_access_ledger" (
	"id" text PRIMARY KEY NOT NULL,
	"proposal_id" text NOT NULL,
	"connection_id" text NOT NULL,
	"viewer_user_id" text NOT NULL,
	"other_participant_profile_id" text NOT NULL,
	"access_type" text DEFAULT 'verified_mobile' NOT NULL,
	"access_kind" text NOT NULL,
	"request_metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_access_type_check" CHECK ("contact_access_ledger"."access_type" in ('verified_mobile')),
	CONSTRAINT "contact_access_kind_check" CHECK ("contact_access_ledger"."access_kind" in ('first_reveal', 'repeat_access'))
);
--> statement-breakpoint
CREATE TABLE "contact_share_consent" (
	"id" text PRIMARY KEY NOT NULL,
	"connection_id" text NOT NULL,
	"member_profile_id" text NOT NULL,
	"contact_method" text DEFAULT 'verified_mobile' NOT NULL,
	"status" text DEFAULT 'consented' NOT NULL,
	"masked_value" text NOT NULL,
	"value_fingerprint" text NOT NULL,
	"consent_text_version" text NOT NULL,
	"consented_at" timestamp with time zone NOT NULL,
	"withdrawn_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_share_consent_method_check" CHECK ("contact_share_consent"."contact_method" in ('verified_mobile')),
	CONSTRAINT "contact_share_consent_status_check" CHECK ("contact_share_consent"."status" in ('consented', 'withdrawn')),
	CONSTRAINT "contact_share_consent_fingerprint_check" CHECK (length("contact_share_consent"."value_fingerprint") = 64)
);
--> statement-breakpoint
CREATE TABLE "introduction_connection" (
	"id" text PRIMARY KEY NOT NULL,
	"proposal_id" text NOT NULL,
	"status" text DEFAULT 'awaiting_contact_consent' NOT NULL,
	"payment_deadline" timestamp with time zone,
	"both_consented_at" timestamp with time zone,
	"fully_paid_at" timestamp with time zone,
	"contact_released_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_reason" text,
	"internal_notes" text DEFAULT '' NOT NULL,
	"escalated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "introduction_connection_status_check" CHECK ("introduction_connection"."status" in ('awaiting_contact_consent', 'awaiting_payments', 'partially_paid', 'fully_paid', 'contact_revealed', 'payment_expired', 'cancellation_pending', 'refund_pending', 'refunded', 'cancelled')),
	CONSTRAINT "introduction_connection_cancel_reason_check" CHECK ("introduction_connection"."cancelled_reason" is null or length("introduction_connection"."cancelled_reason") between 10 and 1000),
	CONSTRAINT "introduction_connection_notes_check" CHECK (length("introduction_connection"."internal_notes") <= 4000)
);
--> statement-breakpoint
CREATE TABLE "payment_action_rate_limit" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_action_rate_limit_count_check" CHECK ("payment_action_rate_limit"."count" > 0)
);
--> statement-breakpoint
CREATE TABLE "payment_attempt" (
	"id" text PRIMARY KEY NOT NULL,
	"obligation_id" text NOT NULL,
	"provider" text NOT NULL,
	"order_id" text NOT NULL,
	"state" text DEFAULT 'created' NOT NULL,
	"expected_currency" text NOT NULL,
	"expected_amount" integer NOT NULL,
	"provider_payment_key" text,
	"provider_status" text,
	"failure_code" text,
	"confirmation_idempotency_key" text NOT NULL,
	"initiated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_attempt_provider_check" CHECK ("payment_attempt"."provider" in ('fake', 'toss')),
	CONSTRAINT "payment_attempt_state_check" CHECK ("payment_attempt"."state" in ('created', 'requested', 'confirming', 'succeeded', 'failed', 'cancelled', 'expired')),
	CONSTRAINT "payment_attempt_currency_check" CHECK ("payment_attempt"."expected_currency" = 'KRW'),
	CONSTRAINT "payment_attempt_amount_check" CHECK ("payment_attempt"."expected_amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "payment_event" (
	"id" text PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"provider_event_id" text NOT NULL,
	"event_type" text NOT NULL,
	"order_id" text,
	"provider_payment_key" text,
	"status" text DEFAULT 'received' NOT NULL,
	"summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"failure_code" text,
	"retry_count" integer DEFAULT 0 NOT NULL,
	"occurred_at" timestamp with time zone,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_event_provider_check" CHECK ("payment_event"."provider" in ('fake', 'toss')),
	CONSTRAINT "payment_event_status_check" CHECK ("payment_event"."status" in ('received', 'processed', 'ignored', 'failed')),
	CONSTRAINT "payment_event_retry_check" CHECK ("payment_event"."retry_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "payment_obligation" (
	"id" text PRIMARY KEY NOT NULL,
	"connection_id" text NOT NULL,
	"participant_profile_id" text NOT NULL,
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"currency" text NOT NULL,
	"amount" integer NOT NULL,
	"proposal_id" text NOT NULL,
	"product_description" text NOT NULL,
	"payment_deadline" timestamp with time zone NOT NULL,
	"provider_payment_key" text,
	"provider_status" text,
	"paid_at" timestamp with time zone,
	"refunded_at" timestamp with time zone,
	"last_failure_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_obligation_provider_check" CHECK ("payment_obligation"."provider" in ('fake', 'toss')),
	CONSTRAINT "payment_obligation_state_check" CHECK ("payment_obligation"."state" in ('pending', 'processing', 'paid', 'failed', 'cancelled', 'refund_pending', 'refunded')),
	CONSTRAINT "payment_obligation_currency_check" CHECK ("payment_obligation"."currency" = 'KRW'),
	CONSTRAINT "payment_obligation_amount_check" CHECK ("payment_obligation"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "refund_request" (
	"id" text PRIMARY KEY NOT NULL,
	"obligation_id" text NOT NULL,
	"provider" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'requested' NOT NULL,
	"reason" text NOT NULL,
	"amount" integer NOT NULL,
	"currency" text NOT NULL,
	"requested_by_user_id" text,
	"actor_kind" text NOT NULL,
	"provider_transaction_key" text,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processing_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"failure_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refund_request_provider_check" CHECK ("refund_request"."provider" in ('fake', 'toss')),
	CONSTRAINT "refund_request_kind_check" CHECK ("refund_request"."kind" in ('automatic_expiry', 'consent_withdrawal', 'staff_cancellation', 'duplicate_payment', 'late_payment', 'exceptional')),
	CONSTRAINT "refund_request_status_check" CHECK ("refund_request"."status" in ('requested', 'processing', 'completed', 'failed')),
	CONSTRAINT "refund_request_actor_check" CHECK (("refund_request"."actor_kind" = 'system' and "refund_request"."requested_by_user_id" is null) or ("refund_request"."actor_kind" = 'admin' and "refund_request"."requested_by_user_id" is not null)),
	CONSTRAINT "refund_request_reason_check" CHECK (length("refund_request"."reason") between 10 and 1000),
	CONSTRAINT "refund_request_amount_check" CHECK ("refund_request"."amount" > 0),
	CONSTRAINT "refund_request_currency_check" CHECK ("refund_request"."currency" = 'KRW')
);
--> statement-breakpoint
ALTER TABLE "notification" DROP CONSTRAINT "notification_type_check";--> statement-breakpoint
ALTER TABLE "audit_event" DROP CONSTRAINT "audit_event_target_type_check";--> statement-breakpoint
ALTER TABLE "connection_participant" ADD CONSTRAINT "connection_participant_connection_id_introduction_connection_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."introduction_connection"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connection_participant" ADD CONSTRAINT "connection_participant_member_profile_id_member_profile_id_fk" FOREIGN KEY ("member_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connection_participant" ADD CONSTRAINT "connection_participant_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_access_ledger" ADD CONSTRAINT "contact_access_ledger_proposal_id_introduction_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."introduction_proposal"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_access_ledger" ADD CONSTRAINT "contact_access_ledger_connection_id_introduction_connection_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."introduction_connection"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_access_ledger" ADD CONSTRAINT "contact_access_ledger_viewer_user_id_user_id_fk" FOREIGN KEY ("viewer_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_access_ledger" ADD CONSTRAINT "contact_access_ledger_other_participant_profile_id_member_profile_id_fk" FOREIGN KEY ("other_participant_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_share_consent" ADD CONSTRAINT "contact_share_consent_connection_id_introduction_connection_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."introduction_connection"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_share_consent" ADD CONSTRAINT "contact_share_consent_member_profile_id_member_profile_id_fk" FOREIGN KEY ("member_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_connection" ADD CONSTRAINT "introduction_connection_proposal_id_introduction_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."introduction_proposal"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD CONSTRAINT "payment_attempt_obligation_id_payment_obligation_id_fk" FOREIGN KEY ("obligation_id") REFERENCES "public"."payment_obligation"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_obligation" ADD CONSTRAINT "payment_obligation_connection_id_introduction_connection_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."introduction_connection"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_obligation" ADD CONSTRAINT "payment_obligation_participant_profile_id_member_profile_id_fk" FOREIGN KEY ("participant_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_obligation" ADD CONSTRAINT "payment_obligation_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_obligation" ADD CONSTRAINT "payment_obligation_proposal_id_introduction_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."introduction_proposal"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refund_request" ADD CONSTRAINT "refund_request_obligation_id_payment_obligation_id_fk" FOREIGN KEY ("obligation_id") REFERENCES "public"."payment_obligation"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refund_request" ADD CONSTRAINT "refund_request_requested_by_user_id_user_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "connection_participant_side_unique" ON "connection_participant" USING btree ("connection_id","side");--> statement-breakpoint
CREATE UNIQUE INDEX "connection_participant_user_unique" ON "connection_participant" USING btree ("connection_id","user_id");--> statement-breakpoint
CREATE INDEX "connection_participant_profile_idx" ON "connection_participant" USING btree ("member_profile_id");--> statement-breakpoint
CREATE INDEX "connection_participant_user_idx" ON "connection_participant" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "contact_access_connection_idx" ON "contact_access_ledger" USING btree ("connection_id","created_at");--> statement-breakpoint
CREATE INDEX "contact_access_viewer_idx" ON "contact_access_ledger" USING btree ("viewer_user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "contact_access_first_reveal_unique" ON "contact_access_ledger" USING btree ("connection_id","viewer_user_id") WHERE "contact_access_ledger"."access_kind" = 'first_reveal';--> statement-breakpoint
CREATE UNIQUE INDEX "contact_share_consent_subject_unique" ON "contact_share_consent" USING btree ("connection_id","member_profile_id","contact_method");--> statement-breakpoint
CREATE INDEX "contact_share_consent_connection_idx" ON "contact_share_consent" USING btree ("connection_id");--> statement-breakpoint
CREATE UNIQUE INDEX "introduction_connection_proposal_unique" ON "introduction_connection" USING btree ("proposal_id");--> statement-breakpoint
CREATE INDEX "introduction_connection_status_idx" ON "introduction_connection" USING btree ("status");--> statement-breakpoint
CREATE INDEX "introduction_connection_deadline_idx" ON "introduction_connection" USING btree ("payment_deadline");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_attempt_order_id_unique" ON "payment_attempt" USING btree ("order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_attempt_confirmation_idempotency_unique" ON "payment_attempt" USING btree ("confirmation_idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_attempt_payment_key_unique" ON "payment_attempt" USING btree ("provider_payment_key") WHERE "payment_attempt"."provider_payment_key" is not null;--> statement-breakpoint
CREATE INDEX "payment_attempt_obligation_idx" ON "payment_attempt" USING btree ("obligation_id");--> statement-breakpoint
CREATE INDEX "payment_attempt_state_idx" ON "payment_attempt" USING btree ("state");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_event_provider_event_unique" ON "payment_event" USING btree ("provider","provider_event_id");--> statement-breakpoint
CREATE INDEX "payment_event_status_idx" ON "payment_event" USING btree ("status");--> statement-breakpoint
CREATE INDEX "payment_event_order_idx" ON "payment_event" USING btree ("order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_obligation_participant_unique" ON "payment_obligation" USING btree ("connection_id","participant_profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_obligation_payment_key_unique" ON "payment_obligation" USING btree ("provider_payment_key") WHERE "payment_obligation"."provider_payment_key" is not null;--> statement-breakpoint
CREATE INDEX "payment_obligation_user_idx" ON "payment_obligation" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "payment_obligation_state_idx" ON "payment_obligation" USING btree ("state");--> statement-breakpoint
CREATE INDEX "payment_obligation_deadline_idx" ON "payment_obligation" USING btree ("payment_deadline");--> statement-breakpoint
CREATE UNIQUE INDEX "refund_request_obligation_unique" ON "refund_request" USING btree ("obligation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "refund_request_idempotency_unique" ON "refund_request" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "refund_request_status_idx" ON "refund_request" USING btree ("status");--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_type_check" CHECK ("notification"."type" in ('introduction_new', 'introduction_expiring', 'introduction_mutual', 'introduction_closed', 'profile_changes_requested', 'contact_consent_required', 'payment_available', 'payment_confirmed', 'connection_completed', 'payment_deadline_approaching', 'connection_payment_closed', 'refund_initiated', 'refund_completed', 'refund_support_required'));--> statement-breakpoint
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_target_type_check" CHECK ("audit_event"."target_type" in ('profile', 'account', 'admin_note', 'proposal', 'candidate_exclusion', 'notification', 'connection', 'consent', 'payment', 'payment_event', 'refund', 'contact_access'));--> statement-breakpoint
CREATE FUNCTION "prevent_contact_access_ledger_mutation"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'contact_access_ledger is append-only';
END;
$$;--> statement-breakpoint
CREATE TRIGGER "contact_access_ledger_append_only"
BEFORE UPDATE OR DELETE ON "contact_access_ledger"
FOR EACH ROW EXECUTE FUNCTION "prevent_contact_access_ledger_mutation"();
