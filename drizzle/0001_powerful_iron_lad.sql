CREATE TABLE "admin_note" (
	"id" text PRIMARY KEY NOT NULL,
	"profile_id" text NOT NULL,
	"author_id" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_note_body_length_check" CHECK (length("admin_note"."body") between 1 and 2000)
);
--> statement-breakpoint
CREATE TABLE "audit_event" (
	"id" text PRIMARY KEY NOT NULL,
	"actor_user_id" text NOT NULL,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"metadata" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_event_target_type_check" CHECK ("audit_event"."target_type" in ('profile', 'account', 'admin_note'))
);
--> statement-breakpoint
CREATE TABLE "matching_pause" (
	"id" text PRIMARY KEY NOT NULL,
	"profile_id" text NOT NULL,
	"actor_user_id" text NOT NULL,
	"reason" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resumed_at" timestamp with time zone,
	CONSTRAINT "matching_pause_reason_length_check" CHECK (length("matching_pause"."reason") between 1 and 500)
);
--> statement-breakpoint
CREATE TABLE "member_profile" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"active_revision_number" integer DEFAULT 1 NOT NULL,
	"completion_percent" integer DEFAULT 0 NOT NULL,
	"submitted_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_profile_status_check" CHECK ("member_profile"."status" in ('draft', 'submitted', 'under_review', 'changes_requested', 'approved', 'rejected', 'paused')),
	CONSTRAINT "member_profile_revision_positive_check" CHECK ("member_profile"."active_revision_number" > 0),
	CONSTRAINT "member_profile_completion_check" CHECK ("member_profile"."completion_percent" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "profile_photo" (
	"id" text PRIMARY KEY NOT NULL,
	"profile_id" text NOT NULL,
	"storage_key" text NOT NULL,
	"position" integer NOT NULL,
	"content_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"checksum_sha256" text NOT NULL,
	"removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_photo_position_check" CHECK ("profile_photo"."position" between 1 and 3),
	CONSTRAINT "profile_photo_content_type_check" CHECK ("profile_photo"."content_type" in ('image/jpeg', 'image/png', 'image/webp')),
	CONSTRAINT "profile_photo_byte_size_check" CHECK ("profile_photo"."byte_size" between 1 and 5242880),
	CONSTRAINT "profile_photo_checksum_check" CHECK (length("profile_photo"."checksum_sha256") = 64)
);
--> statement-breakpoint
CREATE TABLE "profile_review" (
	"id" text PRIMARY KEY NOT NULL,
	"profile_id" text NOT NULL,
	"revision_id" text NOT NULL,
	"reviewer_id" text NOT NULL,
	"decision" text NOT NULL,
	"member_message" text,
	"internal_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_review_decision_check" CHECK ("profile_review"."decision" in ('under_review', 'approved', 'changes_requested', 'rejected'))
);
--> statement-breakpoint
CREATE TABLE "profile_revision" (
	"id" text PRIMARY KEY NOT NULL,
	"profile_id" text NOT NULL,
	"revision_number" integer NOT NULL,
	"state" text DEFAULT 'draft' NOT NULL,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_revision_state_check" CHECK ("profile_revision"."state" in ('draft', 'submitted', 'superseded')),
	CONSTRAINT "profile_revision_number_positive_check" CHECK ("profile_revision"."revision_number" > 0)
);
--> statement-breakpoint
CREATE TABLE "profile_revision_photo" (
	"revision_id" text NOT NULL,
	"photo_id" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_revision_photo_revision_id_photo_id_pk" PRIMARY KEY("revision_id","photo_id"),
	CONSTRAINT "profile_revision_photo_position_check" CHECK ("profile_revision_photo"."position" between 1 and 3)
);
--> statement-breakpoint
CREATE TABLE "profile_section" (
	"revision_id" text NOT NULL,
	"section" text NOT NULL,
	"visibility" text NOT NULL,
	"payload" jsonb NOT NULL,
	"is_complete" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_section_revision_id_section_pk" PRIMARY KEY("revision_id","section"),
	CONSTRAINT "profile_section_name_check" CHECK ("profile_section"."section" in ('basic', 'lifestyle', 'personality', 'relationship', 'preferences', 'introduction')),
	CONSTRAINT "profile_section_visibility_check" CHECK ("profile_section"."visibility" in ('candidate_preview', 'operator_private')),
	CONSTRAINT "profile_section_complete_check" CHECK ("profile_section"."is_complete" in (0, 1))
);
--> statement-breakpoint
ALTER TABLE "admin_note" ADD CONSTRAINT "admin_note_profile_id_member_profile_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."member_profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_note" ADD CONSTRAINT "admin_note_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matching_pause" ADD CONSTRAINT "matching_pause_profile_id_member_profile_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."member_profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matching_pause" ADD CONSTRAINT "matching_pause_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_profile" ADD CONSTRAINT "member_profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_photo" ADD CONSTRAINT "profile_photo_profile_id_member_profile_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."member_profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_review" ADD CONSTRAINT "profile_review_profile_id_member_profile_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."member_profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_review" ADD CONSTRAINT "profile_review_revision_id_profile_revision_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."profile_revision"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_review" ADD CONSTRAINT "profile_review_reviewer_id_user_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_revision" ADD CONSTRAINT "profile_revision_profile_id_member_profile_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."member_profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_revision_photo" ADD CONSTRAINT "profile_revision_photo_revision_id_profile_revision_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."profile_revision"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_revision_photo" ADD CONSTRAINT "profile_revision_photo_photo_id_profile_photo_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."profile_photo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_section" ADD CONSTRAINT "profile_section_revision_id_profile_revision_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."profile_revision"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_note_profile_id_idx" ON "admin_note" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "audit_event_actor_idx" ON "audit_event" USING btree ("actor_user_id");--> statement-breakpoint
CREATE INDEX "audit_event_target_idx" ON "audit_event" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "audit_event_created_at_idx" ON "audit_event" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "matching_pause_profile_id_idx" ON "matching_pause" USING btree ("profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "member_profile_user_id_unique" ON "member_profile" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "member_profile_status_idx" ON "member_profile" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "profile_photo_storage_key_unique" ON "profile_photo" USING btree ("storage_key");--> statement-breakpoint
CREATE UNIQUE INDEX "profile_photo_active_position_unique" ON "profile_photo" USING btree ("profile_id","position") WHERE "profile_photo"."removed_at" is null;--> statement-breakpoint
CREATE INDEX "profile_photo_profile_id_idx" ON "profile_photo" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "profile_review_profile_id_idx" ON "profile_review" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "profile_review_revision_id_idx" ON "profile_review" USING btree ("revision_id");--> statement-breakpoint
CREATE INDEX "profile_review_reviewer_id_idx" ON "profile_review" USING btree ("reviewer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "profile_revision_profile_number_unique" ON "profile_revision" USING btree ("profile_id","revision_number");--> statement-breakpoint
CREATE INDEX "profile_revision_profile_id_idx" ON "profile_revision" USING btree ("profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "profile_revision_photo_position_unique" ON "profile_revision_photo" USING btree ("revision_id","position");--> statement-breakpoint
CREATE INDEX "profile_section_section_idx" ON "profile_section" USING btree ("section");