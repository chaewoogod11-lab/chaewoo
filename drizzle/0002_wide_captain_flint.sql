CREATE TABLE "candidate_exclusion" (
	"id" text PRIMARY KEY NOT NULL,
	"base_profile_id" text NOT NULL,
	"candidate_profile_id" text NOT NULL,
	"actor_user_id" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "candidate_exclusion_distinct_members_check" CHECK ("candidate_exclusion"."base_profile_id" <> "candidate_exclusion"."candidate_profile_id"),
	CONSTRAINT "candidate_exclusion_note_length_check" CHECK (length("candidate_exclusion"."note") <= 1000)
);
--> statement-breakpoint
CREATE TABLE "introduction_participant" (
	"proposal_id" text NOT NULL,
	"member_profile_id" text NOT NULL,
	"side" text NOT NULL,
	"response" text DEFAULT 'pending' NOT NULL,
	"responded_at" timestamp with time zone,
	"active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "introduction_participant_proposal_id_member_profile_id_pk" PRIMARY KEY("proposal_id","member_profile_id"),
	CONSTRAINT "introduction_participant_side_check" CHECK ("introduction_participant"."side" in ('a', 'b')),
	CONSTRAINT "introduction_participant_response_check" CHECK ("introduction_participant"."response" in ('pending', 'accepted', 'declined'))
);
--> statement-breakpoint
CREATE TABLE "introduction_proposal" (
	"id" text PRIMARY KEY NOT NULL,
	"pair_key" text NOT NULL,
	"member_a_profile_id" text NOT NULL,
	"member_b_profile_id" text NOT NULL,
	"member_a_revision_id" text NOT NULL,
	"member_b_revision_id" text NOT NULL,
	"created_by_user_id" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"internal_rationale" text DEFAULT '' NOT NULL,
	"member_a_reason" text DEFAULT '' NOT NULL,
	"member_b_reason" text DEFAULT '' NOT NULL,
	"compatibility" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"internal_notes" text DEFAULT '' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ready_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"cancelled_reason" text,
	"repeat_override_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "introduction_proposal_status_check" CHECK ("introduction_proposal"."status" in ('draft', 'ready', 'sent', 'mutually_accepted', 'declined', 'expired', 'cancelled')),
	CONSTRAINT "introduction_proposal_distinct_members_check" CHECK ("introduction_proposal"."member_a_profile_id" <> "introduction_proposal"."member_b_profile_id"),
	CONSTRAINT "introduction_proposal_pair_key_check" CHECK (length("introduction_proposal"."pair_key") > 0),
	CONSTRAINT "introduction_proposal_reason_length_check" CHECK (length("introduction_proposal"."member_a_reason") <= 2000 and length("introduction_proposal"."member_b_reason") <= 2000)
);
--> statement-breakpoint
CREATE TABLE "introduction_snapshot" (
	"proposal_id" text NOT NULL,
	"recipient_profile_id" text NOT NULL,
	"subject_profile_id" text NOT NULL,
	"member_facing_reason" text NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "introduction_snapshot_proposal_id_recipient_profile_id_pk" PRIMARY KEY("proposal_id","recipient_profile_id"),
	CONSTRAINT "introduction_snapshot_distinct_members_check" CHECK ("introduction_snapshot"."recipient_profile_id" <> "introduction_snapshot"."subject_profile_id"),
	CONSTRAINT "introduction_snapshot_reason_length_check" CHECK (length("introduction_snapshot"."member_facing_reason") between 120 and 2000)
);
--> statement-breakpoint
CREATE TABLE "introduction_snapshot_photo" (
	"proposal_id" text NOT NULL,
	"recipient_profile_id" text NOT NULL,
	"photo_id" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "introduction_snapshot_photo_proposal_id_recipient_profile_id_photo_id_pk" PRIMARY KEY("proposal_id","recipient_profile_id","photo_id"),
	CONSTRAINT "introduction_snapshot_photo_position_check" CHECK ("introduction_snapshot_photo"."position" between 1 and 3)
);
--> statement-breakpoint
CREATE TABLE "member_block" (
	"blocker_profile_id" text NOT NULL,
	"blocked_profile_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_block_blocker_profile_id_blocked_profile_id_pk" PRIMARY KEY("blocker_profile_id","blocked_profile_id"),
	CONSTRAINT "member_block_distinct_members_check" CHECK ("member_block"."blocker_profile_id" <> "member_block"."blocked_profile_id")
);
--> statement-breakpoint
CREATE TABLE "notification" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"proposal_id" text,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_type_check" CHECK ("notification"."type" in ('introduction_new', 'introduction_expiring', 'introduction_mutual', 'introduction_closed', 'profile_changes_requested'))
);
--> statement-breakpoint
CREATE TABLE "notification_outbox" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"proposal_id" text,
	"event_type" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" text DEFAULT 'processed' NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_outbox_status_check" CHECK ("notification_outbox"."status" in ('pending', 'processed', 'failed', 'disabled'))
);
--> statement-breakpoint
ALTER TABLE "audit_event" DROP CONSTRAINT "audit_event_target_type_check";--> statement-breakpoint
ALTER TABLE "audit_event" ALTER COLUMN "actor_user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "audit_event" ADD COLUMN "actor_kind" text DEFAULT 'user' NOT NULL;--> statement-breakpoint
ALTER TABLE "candidate_exclusion" ADD CONSTRAINT "candidate_exclusion_base_profile_id_member_profile_id_fk" FOREIGN KEY ("base_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_exclusion" ADD CONSTRAINT "candidate_exclusion_candidate_profile_id_member_profile_id_fk" FOREIGN KEY ("candidate_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_exclusion" ADD CONSTRAINT "candidate_exclusion_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_participant" ADD CONSTRAINT "introduction_participant_proposal_id_introduction_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."introduction_proposal"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_participant" ADD CONSTRAINT "introduction_participant_member_profile_id_member_profile_id_fk" FOREIGN KEY ("member_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_proposal" ADD CONSTRAINT "introduction_proposal_member_a_profile_id_member_profile_id_fk" FOREIGN KEY ("member_a_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_proposal" ADD CONSTRAINT "introduction_proposal_member_b_profile_id_member_profile_id_fk" FOREIGN KEY ("member_b_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_proposal" ADD CONSTRAINT "introduction_proposal_member_a_revision_id_profile_revision_id_fk" FOREIGN KEY ("member_a_revision_id") REFERENCES "public"."profile_revision"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_proposal" ADD CONSTRAINT "introduction_proposal_member_b_revision_id_profile_revision_id_fk" FOREIGN KEY ("member_b_revision_id") REFERENCES "public"."profile_revision"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_proposal" ADD CONSTRAINT "introduction_proposal_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_snapshot" ADD CONSTRAINT "introduction_snapshot_proposal_id_introduction_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."introduction_proposal"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_snapshot" ADD CONSTRAINT "introduction_snapshot_recipient_profile_id_member_profile_id_fk" FOREIGN KEY ("recipient_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_snapshot" ADD CONSTRAINT "introduction_snapshot_subject_profile_id_member_profile_id_fk" FOREIGN KEY ("subject_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_snapshot_photo" ADD CONSTRAINT "introduction_snapshot_photo_photo_id_profile_photo_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."profile_photo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "introduction_snapshot_photo" ADD CONSTRAINT "introduction_snapshot_photo_snapshot_fk" FOREIGN KEY ("proposal_id","recipient_profile_id") REFERENCES "public"."introduction_snapshot"("proposal_id","recipient_profile_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_block" ADD CONSTRAINT "member_block_blocker_profile_id_member_profile_id_fk" FOREIGN KEY ("blocker_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_block" ADD CONSTRAINT "member_block_blocked_profile_id_member_profile_id_fk" FOREIGN KEY ("blocked_profile_id") REFERENCES "public"."member_profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_proposal_id_introduction_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."introduction_proposal"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_outbox" ADD CONSTRAINT "notification_outbox_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_outbox" ADD CONSTRAINT "notification_outbox_proposal_id_introduction_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."introduction_proposal"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "candidate_exclusion_pair_unique" ON "candidate_exclusion" USING btree ("base_profile_id","candidate_profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "introduction_participant_side_unique" ON "introduction_participant" USING btree ("proposal_id","side");--> statement-breakpoint
CREATE UNIQUE INDEX "introduction_participant_one_active_unique" ON "introduction_participant" USING btree ("member_profile_id") WHERE "introduction_participant"."active" = true;--> statement-breakpoint
CREATE INDEX "introduction_participant_profile_idx" ON "introduction_participant" USING btree ("member_profile_id");--> statement-breakpoint
CREATE INDEX "introduction_proposal_status_idx" ON "introduction_proposal" USING btree ("status");--> statement-breakpoint
CREATE INDEX "introduction_proposal_pair_key_idx" ON "introduction_proposal" USING btree ("pair_key");--> statement-breakpoint
CREATE INDEX "introduction_proposal_expires_at_idx" ON "introduction_proposal" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "introduction_proposal_member_a_idx" ON "introduction_proposal" USING btree ("member_a_profile_id");--> statement-breakpoint
CREATE INDEX "introduction_proposal_member_b_idx" ON "introduction_proposal" USING btree ("member_b_profile_id");--> statement-breakpoint
CREATE INDEX "introduction_snapshot_subject_idx" ON "introduction_snapshot" USING btree ("subject_profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "introduction_snapshot_photo_position_unique" ON "introduction_snapshot_photo" USING btree ("proposal_id","recipient_profile_id","position");--> statement-breakpoint
CREATE INDEX "introduction_snapshot_photo_photo_idx" ON "introduction_snapshot_photo" USING btree ("photo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_dedupe_key_unique" ON "notification" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "notification_user_created_idx" ON "notification" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_outbox_dedupe_key_unique" ON "notification_outbox" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "notification_outbox_status_available_idx" ON "notification_outbox" USING btree ("status","available_at");--> statement-breakpoint
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_actor_check" CHECK (("audit_event"."actor_kind" = 'user' and "audit_event"."actor_user_id" is not null) or ("audit_event"."actor_kind" = 'system' and "audit_event"."actor_user_id" is null));--> statement-breakpoint
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_target_type_check" CHECK ("audit_event"."target_type" in ('profile', 'account', 'admin_note', 'proposal', 'candidate_exclusion', 'notification'));