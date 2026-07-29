import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import {
  memberProfile,
  profilePhoto,
  profileRevision,
} from "./profile";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

export const introductionProposal = pgTable(
  "introduction_proposal",
  {
    id: text("id").primaryKey(),
    pairKey: text("pair_key").notNull(),
    memberAProfileId: text("member_a_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "restrict" }),
    memberBProfileId: text("member_b_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "restrict" }),
    memberARevisionId: text("member_a_revision_id")
      .notNull()
      .references(() => profileRevision.id, { onDelete: "restrict" }),
    memberBRevisionId: text("member_b_revision_id")
      .notNull()
      .references(() => profileRevision.id, { onDelete: "restrict" }),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    status: text("status").default("draft").notNull(),
    internalRationale: text("internal_rationale").default("").notNull(),
    memberAReason: text("member_a_reason").default("").notNull(),
    memberBReason: text("member_b_reason").default("").notNull(),
    compatibility: jsonb("compatibility")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    internalNotes: text("internal_notes").default("").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    readyAt: timestamp("ready_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    cancelledReason: text("cancelled_reason"),
    repeatOverrideReason: text("repeat_override_reason"),
    ...timestamps,
  },
  (table) => [
    index("introduction_proposal_status_idx").on(table.status),
    index("introduction_proposal_pair_key_idx").on(table.pairKey),
    index("introduction_proposal_expires_at_idx").on(table.expiresAt),
    index("introduction_proposal_member_a_idx").on(table.memberAProfileId),
    index("introduction_proposal_member_b_idx").on(table.memberBProfileId),
    check(
      "introduction_proposal_status_check",
      sql`${table.status} in ('draft', 'ready', 'sent', 'mutually_accepted', 'declined', 'expired', 'cancelled')`,
    ),
    check(
      "introduction_proposal_distinct_members_check",
      sql`${table.memberAProfileId} <> ${table.memberBProfileId}`,
    ),
    check(
      "introduction_proposal_pair_key_check",
      sql`length(${table.pairKey}) > 0`,
    ),
    check(
      "introduction_proposal_reason_length_check",
      sql`length(${table.memberAReason}) <= 2000 and length(${table.memberBReason}) <= 2000`,
    ),
  ],
);

export const introductionParticipant = pgTable(
  "introduction_participant",
  {
    proposalId: text("proposal_id")
      .notNull()
      .references(() => introductionProposal.id, { onDelete: "cascade" }),
    memberProfileId: text("member_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "restrict" }),
    side: text("side").notNull(),
    response: text("response").default("pending").notNull(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    active: boolean("active").default(false).notNull(),
    concurrencyOverride: boolean("concurrency_override").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.proposalId, table.memberProfileId] }),
    uniqueIndex("introduction_participant_side_unique").on(
      table.proposalId,
      table.side,
    ),
    uniqueIndex("introduction_participant_one_active_unique")
      .on(table.memberProfileId)
      .where(
        sql`${table.active} = true and ${table.concurrencyOverride} = false`,
      ),
    index("introduction_participant_profile_idx").on(table.memberProfileId),
    check(
      "introduction_participant_side_check",
      sql`${table.side} in ('a', 'b')`,
    ),
    check(
      "introduction_participant_response_check",
      sql`${table.response} in ('pending', 'accepted', 'declined')`,
    ),
  ],
);

export type LimitedIntroductionSnapshot = {
  displayName: string;
  age: number;
  activityRegion: string;
  occupationDisplay?: string;
  religion?: string;
  heightCm?: number;
  military?: string;
  introduction: string;
  lifestyleHighlights: string[];
  relationshipHighlights: string[];
  interestHighlights: string[];
};

export const introductionSnapshot = pgTable(
  "introduction_snapshot",
  {
    proposalId: text("proposal_id")
      .notNull()
      .references(() => introductionProposal.id, { onDelete: "cascade" }),
    recipientProfileId: text("recipient_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "restrict" }),
    subjectProfileId: text("subject_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "restrict" }),
    memberFacingReason: text("member_facing_reason").notNull(),
    payload: jsonb("payload").$type<LimitedIntroductionSnapshot>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.proposalId, table.recipientProfileId] }),
    index("introduction_snapshot_subject_idx").on(table.subjectProfileId),
    check(
      "introduction_snapshot_distinct_members_check",
      sql`${table.recipientProfileId} <> ${table.subjectProfileId}`,
    ),
    check(
      "introduction_snapshot_reason_length_check",
      sql`length(${table.memberFacingReason}) between 120 and 2000`,
    ),
  ],
);

export const introductionSnapshotPhoto = pgTable(
  "introduction_snapshot_photo",
  {
    proposalId: text("proposal_id").notNull(),
    recipientProfileId: text("recipient_profile_id").notNull(),
    photoId: text("photo_id")
      .notNull()
      .references(() => profilePhoto.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.proposalId,
        table.recipientProfileId,
        table.photoId,
      ],
    }),
    uniqueIndex("introduction_snapshot_photo_position_unique").on(
      table.proposalId,
      table.recipientProfileId,
      table.position,
    ),
    index("introduction_snapshot_photo_photo_idx").on(table.photoId),
    foreignKey({
      columns: [table.proposalId, table.recipientProfileId],
      foreignColumns: [
        introductionSnapshot.proposalId,
        introductionSnapshot.recipientProfileId,
      ],
      name: "introduction_snapshot_photo_snapshot_fk",
    }).onDelete("cascade"),
    check(
      "introduction_snapshot_photo_position_check",
      sql`${table.position} between 1 and 3`,
    ),
  ],
);

export const memberBlock = pgTable(
  "member_block",
  {
    blockerProfileId: text("blocker_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "cascade" }),
    blockedProfileId: text("blocked_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "cascade" }),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    proposalId: text("proposal_id").references(() => introductionProposal.id, {
      onDelete: "restrict",
    }),
    source: text("source").default("legacy").notNull(),
    sourceReferenceId: text("source_reference_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.blockerProfileId, table.blockedProfileId],
    }),
    check(
      "member_block_distinct_members_check",
      sql`${table.blockerProfileId} <> ${table.blockedProfileId}`,
    ),
    check(
      "member_block_source_check",
      sql`${table.source} in ('legacy', 'member', 'report', 'staff')`,
    ),
  ],
);

export const candidateExclusion = pgTable(
  "candidate_exclusion",
  {
    id: text("id").primaryKey(),
    baseProfileId: text("base_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "cascade" }),
    candidateProfileId: text("candidate_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "cascade" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    note: text("note").default("").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("candidate_exclusion_pair_unique").on(
      table.baseProfileId,
      table.candidateProfileId,
    ),
    check(
      "candidate_exclusion_distinct_members_check",
      sql`${table.baseProfileId} <> ${table.candidateProfileId}`,
    ),
    check(
      "candidate_exclusion_note_length_check",
      sql`length(${table.note}) <= 1000`,
    ),
  ],
);

export const notification = pgTable(
  "notification",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    proposalId: text("proposal_id").references(() => introductionProposal.id, {
      onDelete: "cascade",
    }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("notification_dedupe_key_unique").on(table.dedupeKey),
    index("notification_user_created_idx").on(table.userId, table.createdAt),
    check(
      "notification_type_check",
      sql`${table.type} in ('introduction_new', 'introduction_expiring', 'introduction_mutual', 'introduction_closed', 'profile_changes_requested', 'contact_consent_required', 'payment_available', 'payment_confirmed', 'connection_completed', 'payment_deadline_approaching', 'connection_payment_closed', 'refund_initiated', 'refund_completed', 'refund_support_required', 'feedback_request_available', 'support_response_available', 'report_information_requested', 'report_status_updated', 'account_sanction', 'data_export_ready', 'deletion_request_received', 'payment_support_update', 'urgent_safety_internal')`,
    ),
  ],
);

export const notificationOutbox = pgTable(
  "notification_outbox",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    proposalId: text("proposal_id").references(() => introductionProposal.id, {
      onDelete: "cascade",
    }),
    eventType: text("event_type").notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: text("status").default("processed").notNull(),
    availableAt: timestamp("available_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    attempts: integer("attempts").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("notification_outbox_dedupe_key_unique").on(table.dedupeKey),
    index("notification_outbox_status_available_idx").on(
      table.status,
      table.availableAt,
    ),
    check(
      "notification_outbox_status_check",
      sql`${table.status} in ('pending', 'processed', 'failed', 'disabled')`,
    ),
  ],
);

export const introductionProposalRelations = relations(
  introductionProposal,
  ({ one, many }) => ({
    memberAProfile: one(memberProfile, {
      fields: [introductionProposal.memberAProfileId],
      references: [memberProfile.id],
      relationName: "proposalMemberA",
    }),
    memberBProfile: one(memberProfile, {
      fields: [introductionProposal.memberBProfileId],
      references: [memberProfile.id],
      relationName: "proposalMemberB",
    }),
    creator: one(user, {
      fields: [introductionProposal.createdByUserId],
      references: [user.id],
    }),
    participants: many(introductionParticipant),
    snapshots: many(introductionSnapshot),
    snapshotPhotos: many(introductionSnapshotPhoto),
  }),
);

export const introductionParticipantRelations = relations(
  introductionParticipant,
  ({ one }) => ({
    proposal: one(introductionProposal, {
      fields: [introductionParticipant.proposalId],
      references: [introductionProposal.id],
    }),
    profile: one(memberProfile, {
      fields: [introductionParticipant.memberProfileId],
      references: [memberProfile.id],
    }),
  }),
);

export const introductionSnapshotRelations = relations(
  introductionSnapshot,
  ({ one, many }) => ({
    proposal: one(introductionProposal, {
      fields: [introductionSnapshot.proposalId],
      references: [introductionProposal.id],
    }),
    photos: many(introductionSnapshotPhoto),
  }),
);

export const introductionSnapshotPhotoRelations = relations(
  introductionSnapshotPhoto,
  ({ one }) => ({
    snapshot: one(introductionSnapshot, {
      fields: [
        introductionSnapshotPhoto.proposalId,
        introductionSnapshotPhoto.recipientProfileId,
      ],
      references: [
        introductionSnapshot.proposalId,
        introductionSnapshot.recipientProfileId,
      ],
    }),
    photo: one(profilePhoto, {
      fields: [introductionSnapshotPhoto.photoId],
      references: [profilePhoto.id],
    }),
  }),
);
