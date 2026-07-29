CREATE TABLE "data_export_request" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"storage_key" text,
	"content_type" text DEFAULT 'application/json' NOT NULL,
	"byte_size" integer,
	"checksum_sha256" text,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processing_at" timestamp with time zone,
	"ready_at" timestamp with time zone,
	"download_expires_at" timestamp with time zone,
	"access_count" integer DEFAULT 0 NOT NULL,
	"last_accessed_at" timestamp with time zone,
	"failure_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "data_export_status_check" CHECK ("data_export_request"."status" in ('queued', 'processing', 'ready', 'failed', 'expired')),
	CONSTRAINT "data_export_content_type_check" CHECK ("data_export_request"."content_type" = 'application/json'),
	CONSTRAINT "data_export_access_count_check" CHECK ("data_export_request"."access_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "data_lifecycle_event" (
	"id" text PRIMARY KEY NOT NULL,
	"deletion_request_id" text,
	"subject_user_id" text NOT NULL,
	"actor_user_id" text,
	"actor_kind" text DEFAULT 'system' NOT NULL,
	"action" text NOT NULL,
	"category" text NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "data_lifecycle_actor_check" CHECK (("data_lifecycle_event"."actor_kind" = 'user' and "data_lifecycle_event"."actor_user_id" is not null) or ("data_lifecycle_event"."actor_kind" = 'system' and "data_lifecycle_event"."actor_user_id" is null)),
	CONSTRAINT "data_lifecycle_category_check" CHECK ("data_lifecycle_event"."category" in ('authentication', 'profile_and_photos', 'introduction_snapshots', 'payments_and_refunds', 'contact_access', 'feedback', 'safety', 'audit'))
);
--> statement-breakpoint
CREATE TABLE "deletion_request" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"status" text DEFAULT 'requested' NOT NULL,
	"reason" text,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"eligible_at" timestamp with time zone NOT NULL,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deletion_request_status_check" CHECK ("deletion_request"."status" in ('requested', 'scheduled', 'anonymized', 'cancelled', 'rejected')),
	CONSTRAINT "deletion_request_reason_check" CHECK ("deletion_request"."reason" is null or length("deletion_request"."reason") between 1 and 1000)
);
--> statement-breakpoint
CREATE TABLE "evidence_access_ledger" (
	"id" text PRIMARY KEY NOT NULL,
	"evidence_id" text NOT NULL,
	"case_id" text NOT NULL,
	"viewer_user_id" text NOT NULL,
	"viewer_role" text NOT NULL,
	"access_kind" text NOT NULL,
	"request_metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evidence_access_role_check" CHECK ("evidence_access_ledger"."viewer_role" in ('member', 'operator', 'admin')),
	CONSTRAINT "evidence_access_kind_check" CHECK ("evidence_access_ledger"."access_kind" in ('reporter_view', 'staff_view'))
);
--> statement-breakpoint
CREATE TABLE "feedback_request" (
	"id" text PRIMARY KEY NOT NULL,
	"connection_id" text NOT NULL,
	"proposal_id" text NOT NULL,
	"participant_profile_id" text NOT NULL,
	"user_id" text NOT NULL,
	"checkpoint" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"skipped_at" timestamp with time zone,
	"last_reminded_at" timestamp with time zone,
	"reminder_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_request_checkpoint_check" CHECK ("feedback_request"."checkpoint" in ('initial_conversation', 'first_meeting', 'relationship_outcome')),
	CONSTRAINT "feedback_request_state_check" CHECK ("feedback_request"."state" in ('pending', 'completed', 'skipped')),
	CONSTRAINT "feedback_request_reminder_count_check" CHECK ("feedback_request"."reminder_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "feedback_revision" (
	"id" text PRIMARY KEY NOT NULL,
	"feedback_id" text NOT NULL,
	"revision_number" integer NOT NULL,
	"answers" jsonb NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_revision_positive_check" CHECK ("feedback_revision"."revision_number" > 0)
);
--> statement-breakpoint
CREATE TABLE "introduction_feedback" (
	"id" text PRIMARY KEY NOT NULL,
	"request_id" text NOT NULL,
	"connection_id" text NOT NULL,
	"proposal_id" text NOT NULL,
	"participant_profile_id" text NOT NULL,
	"user_id" text NOT NULL,
	"current_revision_number" integer DEFAULT 1 NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "introduction_feedback_revision_positive_check" CHECK ("introduction_feedback"."current_revision_number" > 0)
);
--> statement-breakpoint
CREATE TABLE "member_report" (
	"id" text PRIMARY KEY NOT NULL,
	"reporter_user_id" text NOT NULL,
	"reporter_profile_id" text NOT NULL,
	"reported_profile_id" text NOT NULL,
	"proposal_id" text NOT NULL,
	"connection_id" text NOT NULL,
	"category" text NOT NULL,
	"severity" text NOT NULL,
	"description" text NOT NULL,
	"occurred_at" timestamp with time zone,
	"contact_ongoing" boolean DEFAULT false NOT NULL,
	"currently_unsafe" boolean DEFAULT false NOT NULL,
	"wants_block" boolean DEFAULT false NOT NULL,
	"wants_support_contact" boolean DEFAULT false NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_report_category_check" CHECK ("member_report"."category" in ('profile_or_photo_mismatch', 'lost_contact', 'cancelled_meeting', 'no_show', 'harassment', 'insult_or_threat', 'unwanted_sexual_behavior', 'money_request_or_scam', 'impersonation', 'privacy_violation', 'off_platform_solicitation', 'physical_threat_or_emergency', 'other')),
	CONSTRAINT "member_report_severity_check" CHECK ("member_report"."severity" in ('low', 'medium', 'high', 'urgent')),
	CONSTRAINT "member_report_description_check" CHECK (length("member_report"."description") between 20 and 5000),
	CONSTRAINT "member_report_distinct_profiles_check" CHECK ("member_report"."reporter_profile_id" <> "member_report"."reported_profile_id")
);
--> statement-breakpoint
CREATE TABLE "member_sanction" (
	"id" text PRIMARY KEY NOT NULL,
	"target_user_id" text NOT NULL,
	"target_profile_id" text NOT NULL,
	"case_id" text,
	"action" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"reason" text NOT NULL,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"prior_account_status" text NOT NULL,
	"prior_profile_status" text NOT NULL,
	"applied_by_user_id" text NOT NULL,
	"reversed_at" timestamp with time zone,
	"reversed_by_user_id" text,
	"reversal_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_sanction_action_check" CHECK ("member_sanction"."action" in ('warning', 'matching_pause', 'temporary_suspension', 'permanent_ban', 'profile_changes_required', 'payment_or_support_review', 'no_action')),
	CONSTRAINT "member_sanction_status_check" CHECK ("member_sanction"."status" in ('active', 'expired', 'reversed')),
	CONSTRAINT "member_sanction_prior_account_check" CHECK ("member_sanction"."prior_account_status" in ('active', 'suspended', 'deleted')),
	CONSTRAINT "member_sanction_prior_profile_check" CHECK ("member_sanction"."prior_profile_status" in ('draft', 'submitted', 'under_review', 'changes_requested', 'approved', 'rejected', 'paused')),
	CONSTRAINT "member_sanction_reason_check" CHECK (length("member_sanction"."reason") between 10 and 2000),
	CONSTRAINT "member_sanction_reversal_check" CHECK ("member_sanction"."reversal_reason" is null or length("member_sanction"."reversal_reason") between 10 and 2000)
);
--> statement-breakpoint
CREATE TABLE "moderation_case" (
	"id" text PRIMARY KEY NOT NULL,
	"report_id" text NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"severity" text NOT NULL,
	"assigned_to_user_id" text,
	"first_viewed_at" timestamp with time zone,
	"assigned_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"resolution" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "moderation_case_status_check" CHECK ("moderation_case"."status" in ('new', 'triaged', 'awaiting_information', 'under_review', 'action_required', 'resolved', 'dismissed', 'escalated', 'reopened')),
	CONSTRAINT "moderation_case_severity_check" CHECK ("moderation_case"."severity" in ('low', 'medium', 'high', 'urgent')),
	CONSTRAINT "moderation_case_resolution_check" CHECK ("moderation_case"."resolution" is null or length("moderation_case"."resolution") between 10 and 3000)
);
--> statement-breakpoint
CREATE TABLE "moderation_case_event" (
	"id" text PRIMARY KEY NOT NULL,
	"case_id" text NOT NULL,
	"actor_user_id" text,
	"actor_kind" text DEFAULT 'user' NOT NULL,
	"event_type" text NOT NULL,
	"from_status" text,
	"to_status" text,
	"member_visible" boolean DEFAULT false NOT NULL,
	"message" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "moderation_case_event_actor_check" CHECK (("moderation_case_event"."actor_kind" = 'user' and "moderation_case_event"."actor_user_id" is not null) or ("moderation_case_event"."actor_kind" = 'system' and "moderation_case_event"."actor_user_id" is null)),
	CONSTRAINT "moderation_case_event_message_check" CHECK ("moderation_case_event"."message" is null or length("moderation_case_event"."message") between 1 and 5000)
);
--> statement-breakpoint
CREATE TABLE "operational_job" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"dedupe_key" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"run_after" timestamp with time zone DEFAULT now() NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 5 NOT NULL,
	"locked_at" timestamp with time zone,
	"locked_by" text,
	"completed_at" timestamp with time zone,
	"failure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "operational_job_type_check" CHECK ("operational_job"."type" in ('feedback_reminder', 'proposal_expiration', 'connection_expiration', 'refund_reconciliation', 'payment_event_reconciliation', 'notification_delivery', 'sanction_expiration', 'lifecycle_scan', 'export_generation')),
	CONSTRAINT "operational_job_status_check" CHECK ("operational_job"."status" in ('pending', 'running', 'succeeded', 'failed', 'dead')),
	CONSTRAINT "operational_job_attempts_check" CHECK ("operational_job"."attempts" >= 0 and "operational_job"."max_attempts" between 1 and 20)
);
--> statement-breakpoint
CREATE TABLE "report_evidence" (
	"id" text PRIMARY KEY NOT NULL,
	"report_id" text NOT NULL,
	"uploader_user_id" text NOT NULL,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"checksum_sha256" text NOT NULL,
	"scan_status" text DEFAULT 'pending' NOT NULL,
	"sanitized" boolean DEFAULT false NOT NULL,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_evidence_content_type_check" CHECK ("report_evidence"."content_type" in ('image/jpeg', 'image/png', 'application/pdf')),
	CONSTRAINT "report_evidence_byte_size_check" CHECK ("report_evidence"."byte_size" between 1 and 20971520),
	CONSTRAINT "report_evidence_checksum_check" CHECK (length("report_evidence"."checksum_sha256") = 64),
	CONSTRAINT "report_evidence_scan_status_check" CHECK ("report_evidence"."scan_status" in ('pending', 'clean', 'rejected', 'failed', 'not_required'))
);
--> statement-breakpoint
CREATE TABLE "support_message" (
	"id" text PRIMARY KEY NOT NULL,
	"request_id" text NOT NULL,
	"author_user_id" text NOT NULL,
	"author_role" text NOT NULL,
	"kind" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "support_message_author_role_check" CHECK ("support_message"."author_role" in ('member', 'operator', 'admin')),
	CONSTRAINT "support_message_kind_check" CHECK ("support_message"."kind" in ('member_message', 'staff_reply', 'internal_note')),
	CONSTRAINT "support_message_body_check" CHECK (length("support_message"."body") between 5 and 5000)
);
--> statement-breakpoint
CREATE TABLE "support_request" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"category" text NOT NULL,
	"status" text DEFAULT 'submitted' NOT NULL,
	"subject" text NOT NULL,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "support_request_category_check" CHECK ("support_request"."category" in ('payment_and_refund', 'contact_release', 'profile_and_verification', 'introduction_result', 'report_and_safety', 'privacy_and_deletion', 'other')),
	CONSTRAINT "support_request_status_check" CHECK ("support_request"."status" in ('submitted', 'in_review', 'waiting_for_member', 'resolved', 'closed')),
	CONSTRAINT "support_request_subject_check" CHECK (length("support_request"."subject") between 5 and 200)
);
--> statement-breakpoint
ALTER TABLE "notification" DROP CONSTRAINT "notification_type_check";--> statement-breakpoint
ALTER TABLE "audit_event" DROP CONSTRAINT "audit_event_target_type_check";--> statement-breakpoint
ALTER TABLE "member_block" ADD COLUMN "created_by_user_id" text;--> statement-breakpoint
ALTER TABLE "member_block" ADD COLUMN "proposal_id" text;--> statement-breakpoint
ALTER TABLE "member_block" ADD COLUMN "source" text DEFAULT 'legacy' NOT NULL;--> statement-breakpoint
ALTER TABLE "member_block" ADD COLUMN "source_reference_id" text;--> statement-breakpoint
ALTER TABLE "data_export_request" ADD CONSTRAINT "data_export_request_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_lifecycle_event" ADD CONSTRAINT "data_lifecycle_event_deletion_request_id_deletion_request_id_fk" FOREIGN KEY ("deletion_request_id") REFERENCES "public"."deletion_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_lifecycle_event" ADD CONSTRAINT "data_lifecycle_event_subject_user_id_user_id_fk" FOREIGN KEY ("subject_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_lifecycle_event" ADD CONSTRAINT "data_lifecycle_event_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deletion_request" ADD CONSTRAINT "deletion_request_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_access_ledger" ADD CONSTRAINT "evidence_access_ledger_evidence_id_report_evidence_id_fk" FOREIGN KEY ("evidence_id") REFERENCES "public"."report_evidence"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_access_ledger" ADD CONSTRAINT "evidence_access_ledger_case_id_moderation_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."moderation_case"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_access_ledger" ADD CONSTRAINT "evidence_access_ledger_viewer_user_id_user_id_fk" FOREIGN KEY ("viewer_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_request" ADD CONSTRAINT "feedback_request_connection_id_introduction_connection_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."introduction_connection"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_request" ADD CONSTRAINT "feedback_request_proposal_id_introduction_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."introduction_proposal"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_request" ADD CONSTRAINT "feedback_request_participant_profile_id_member_profile_id_fk" FOREIGN KEY ("participant_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_request" ADD CONSTRAINT "feedback_request_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_revision" ADD CONSTRAINT "feedback_revision_feedback_id_introduction_feedback_id_fk" FOREIGN KEY ("feedback_id") REFERENCES "public"."introduction_feedback"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_revision" ADD CONSTRAINT "feedback_revision_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_feedback" ADD CONSTRAINT "introduction_feedback_request_id_feedback_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."feedback_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_feedback" ADD CONSTRAINT "introduction_feedback_connection_id_introduction_connection_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."introduction_connection"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_feedback" ADD CONSTRAINT "introduction_feedback_proposal_id_introduction_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."introduction_proposal"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_feedback" ADD CONSTRAINT "introduction_feedback_participant_profile_id_member_profile_id_fk" FOREIGN KEY ("participant_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_feedback" ADD CONSTRAINT "introduction_feedback_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_report" ADD CONSTRAINT "member_report_reporter_user_id_user_id_fk" FOREIGN KEY ("reporter_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_report" ADD CONSTRAINT "member_report_reporter_profile_id_member_profile_id_fk" FOREIGN KEY ("reporter_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_report" ADD CONSTRAINT "member_report_reported_profile_id_member_profile_id_fk" FOREIGN KEY ("reported_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_report" ADD CONSTRAINT "member_report_proposal_id_introduction_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."introduction_proposal"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_report" ADD CONSTRAINT "member_report_connection_id_introduction_connection_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."introduction_connection"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_sanction" ADD CONSTRAINT "member_sanction_target_user_id_user_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_sanction" ADD CONSTRAINT "member_sanction_target_profile_id_member_profile_id_fk" FOREIGN KEY ("target_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_sanction" ADD CONSTRAINT "member_sanction_case_id_moderation_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."moderation_case"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_sanction" ADD CONSTRAINT "member_sanction_applied_by_user_id_user_id_fk" FOREIGN KEY ("applied_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_sanction" ADD CONSTRAINT "member_sanction_reversed_by_user_id_user_id_fk" FOREIGN KEY ("reversed_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_case" ADD CONSTRAINT "moderation_case_report_id_member_report_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."member_report"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_case" ADD CONSTRAINT "moderation_case_assigned_to_user_id_user_id_fk" FOREIGN KEY ("assigned_to_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_case_event" ADD CONSTRAINT "moderation_case_event_case_id_moderation_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."moderation_case"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_case_event" ADD CONSTRAINT "moderation_case_event_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_evidence" ADD CONSTRAINT "report_evidence_report_id_member_report_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."member_report"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_evidence" ADD CONSTRAINT "report_evidence_uploader_user_id_user_id_fk" FOREIGN KEY ("uploader_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_message" ADD CONSTRAINT "support_message_request_id_support_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."support_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_message" ADD CONSTRAINT "support_message_author_user_id_user_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_request" ADD CONSTRAINT "support_request_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "data_export_storage_key_unique" ON "data_export_request" USING btree ("storage_key") WHERE "data_export_request"."storage_key" is not null;--> statement-breakpoint
CREATE INDEX "data_export_user_idx" ON "data_export_request" USING btree ("user_id","requested_at");--> statement-breakpoint
CREATE INDEX "data_export_status_idx" ON "data_export_request" USING btree ("status","requested_at");--> statement-breakpoint
CREATE INDEX "data_lifecycle_subject_idx" ON "data_lifecycle_event" USING btree ("subject_user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "deletion_request_user_unique" ON "deletion_request" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "deletion_request_status_eligible_idx" ON "deletion_request" USING btree ("status","eligible_at");--> statement-breakpoint
CREATE INDEX "evidence_access_evidence_idx" ON "evidence_access_ledger" USING btree ("evidence_id","created_at");--> statement-breakpoint
CREATE INDEX "evidence_access_viewer_idx" ON "evidence_access_ledger" USING btree ("viewer_user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "feedback_request_subject_checkpoint_unique" ON "feedback_request" USING btree ("connection_id","participant_profile_id","checkpoint");--> statement-breakpoint
CREATE INDEX "feedback_request_user_due_idx" ON "feedback_request" USING btree ("user_id","state","due_at");--> statement-breakpoint
CREATE INDEX "feedback_request_due_idx" ON "feedback_request" USING btree ("state","due_at");--> statement-breakpoint
CREATE UNIQUE INDEX "feedback_revision_number_unique" ON "feedback_revision" USING btree ("feedback_id","revision_number");--> statement-breakpoint
CREATE INDEX "feedback_revision_feedback_idx" ON "feedback_revision" USING btree ("feedback_id");--> statement-breakpoint
CREATE UNIQUE INDEX "introduction_feedback_request_unique" ON "introduction_feedback" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "introduction_feedback_user_idx" ON "introduction_feedback" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "introduction_feedback_proposal_idx" ON "introduction_feedback" USING btree ("proposal_id");--> statement-breakpoint
CREATE INDEX "member_report_reporter_idx" ON "member_report" USING btree ("reporter_user_id","created_at");--> statement-breakpoint
CREATE INDEX "member_report_reported_idx" ON "member_report" USING btree ("reported_profile_id","created_at");--> statement-breakpoint
CREATE INDEX "member_report_severity_idx" ON "member_report" USING btree ("severity","created_at");--> statement-breakpoint
CREATE INDEX "member_sanction_target_idx" ON "member_sanction" USING btree ("target_user_id","status","expires_at");--> statement-breakpoint
CREATE INDEX "member_sanction_case_idx" ON "member_sanction" USING btree ("case_id");--> statement-breakpoint
CREATE UNIQUE INDEX "member_sanction_active_action_unique" ON "member_sanction" USING btree ("target_profile_id","action") WHERE "member_sanction"."status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "moderation_case_report_unique" ON "moderation_case" USING btree ("report_id");--> statement-breakpoint
CREATE INDEX "moderation_case_queue_idx" ON "moderation_case" USING btree ("status","severity","created_at");--> statement-breakpoint
CREATE INDEX "moderation_case_assignee_idx" ON "moderation_case" USING btree ("assigned_to_user_id","status");--> statement-breakpoint
CREATE INDEX "moderation_case_event_case_idx" ON "moderation_case_event" USING btree ("case_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "operational_job_dedupe_unique" ON "operational_job" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "operational_job_claim_idx" ON "operational_job" USING btree ("status","run_after","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "report_evidence_storage_key_unique" ON "report_evidence" USING btree ("storage_key");--> statement-breakpoint
CREATE INDEX "report_evidence_report_idx" ON "report_evidence" USING btree ("report_id");--> statement-breakpoint
CREATE INDEX "report_evidence_scan_status_idx" ON "report_evidence" USING btree ("scan_status");--> statement-breakpoint
CREATE INDEX "support_message_request_idx" ON "support_message" USING btree ("request_id","created_at");--> statement-breakpoint
CREATE INDEX "support_request_user_idx" ON "support_request" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "support_request_queue_idx" ON "support_request" USING btree ("status","updated_at");--> statement-breakpoint
ALTER TABLE "member_block" ADD CONSTRAINT "member_block_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_block" ADD CONSTRAINT "member_block_proposal_id_introduction_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."introduction_proposal"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_block" ADD CONSTRAINT "member_block_source_check" CHECK ("member_block"."source" in ('legacy', 'member', 'report', 'staff'));--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_type_check" CHECK ("notification"."type" in ('introduction_new', 'introduction_expiring', 'introduction_mutual', 'introduction_closed', 'profile_changes_requested', 'contact_consent_required', 'payment_available', 'payment_confirmed', 'connection_completed', 'payment_deadline_approaching', 'connection_payment_closed', 'refund_initiated', 'refund_completed', 'refund_support_required', 'feedback_request_available', 'support_response_available', 'report_information_requested', 'report_status_updated', 'account_sanction', 'data_export_ready', 'deletion_request_received', 'payment_support_update', 'urgent_safety_internal'));--> statement-breakpoint
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_target_type_check" CHECK ("audit_event"."target_type" in ('profile', 'account', 'admin_note', 'proposal', 'candidate_exclusion', 'notification', 'connection', 'consent', 'payment', 'payment_event', 'refund', 'contact_access', 'feedback', 'report', 'moderation_case', 'evidence', 'sanction', 'block', 'support', 'deletion', 'export', 'operational_job', 'lifecycle'));--> statement-breakpoint
CREATE OR REPLACE FUNCTION phase5_prevent_append_only_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'append-only Phase 5 record cannot be changed';
END;
$$;--> statement-breakpoint
CREATE TRIGGER feedback_revision_append_only
BEFORE UPDATE OR DELETE ON feedback_revision
FOR EACH ROW EXECUTE FUNCTION phase5_prevent_append_only_mutation();--> statement-breakpoint
CREATE TRIGGER member_report_append_only
BEFORE UPDATE OR DELETE ON member_report
FOR EACH ROW EXECUTE FUNCTION phase5_prevent_append_only_mutation();--> statement-breakpoint
CREATE TRIGGER moderation_case_event_append_only
BEFORE UPDATE OR DELETE ON moderation_case_event
FOR EACH ROW EXECUTE FUNCTION phase5_prevent_append_only_mutation();--> statement-breakpoint
CREATE TRIGGER evidence_access_ledger_append_only
BEFORE UPDATE OR DELETE ON evidence_access_ledger
FOR EACH ROW EXECUTE FUNCTION phase5_prevent_append_only_mutation();--> statement-breakpoint
CREATE TRIGGER data_lifecycle_event_append_only
BEFORE UPDATE OR DELETE ON data_lifecycle_event
FOR EACH ROW EXECUTE FUNCTION phase5_prevent_append_only_mutation();--> statement-breakpoint
CREATE TRIGGER support_message_append_only
BEFORE UPDATE OR DELETE ON support_message
FOR EACH ROW EXECUTE FUNCTION phase5_prevent_append_only_mutation();
