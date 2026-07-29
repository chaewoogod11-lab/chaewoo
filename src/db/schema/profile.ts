import { relations, sql } from "drizzle-orm";
import {
  check,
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

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

export const memberProfile = pgTable(
  "member_profile",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: text("status").default("draft").notNull(),
    activeRevisionNumber: integer("active_revision_number").default(1).notNull(),
    completionPercent: integer("completion_percent").default(0).notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("member_profile_user_id_unique").on(table.userId),
    index("member_profile_status_idx").on(table.status),
    check(
      "member_profile_status_check",
      sql`${table.status} in ('draft', 'submitted', 'under_review', 'changes_requested', 'approved', 'rejected', 'paused')`,
    ),
    check(
      "member_profile_revision_positive_check",
      sql`${table.activeRevisionNumber} > 0`,
    ),
    check(
      "member_profile_completion_check",
      sql`${table.completionPercent} between 0 and 100`,
    ),
  ],
);

export const profileRevision = pgTable(
  "profile_revision",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "cascade" }),
    revisionNumber: integer("revision_number").notNull(),
    state: text("state").default("draft").notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("profile_revision_profile_number_unique").on(
      table.profileId,
      table.revisionNumber,
    ),
    index("profile_revision_profile_id_idx").on(table.profileId),
    check(
      "profile_revision_state_check",
      sql`${table.state} in ('draft', 'submitted', 'superseded')`,
    ),
    check(
      "profile_revision_number_positive_check",
      sql`${table.revisionNumber} > 0`,
    ),
  ],
);

export const profileSection = pgTable(
  "profile_section",
  {
    revisionId: text("revision_id")
      .notNull()
      .references(() => profileRevision.id, { onDelete: "cascade" }),
    section: text("section").notNull(),
    visibility: text("visibility").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    isComplete: integer("is_complete").default(1).notNull(),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.revisionId, table.section] }),
    index("profile_section_section_idx").on(table.section),
    check(
      "profile_section_name_check",
      sql`${table.section} in ('basic', 'lifestyle', 'personality', 'relationship', 'preferences', 'introduction')`,
    ),
    check(
      "profile_section_visibility_check",
      sql`${table.visibility} in ('candidate_preview', 'operator_private')`,
    ),
    check(
      "profile_section_complete_check",
      sql`${table.isComplete} in (0, 1)`,
    ),
  ],
);

export const profilePhoto = pgTable(
  "profile_photo",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "cascade" }),
    storageKey: text("storage_key").notNull(),
    position: integer("position").notNull(),
    contentType: text("content_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    checksumSha256: text("checksum_sha256").notNull(),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("profile_photo_storage_key_unique").on(table.storageKey),
    uniqueIndex("profile_photo_active_position_unique")
      .on(table.profileId, table.position)
      .where(sql`${table.removedAt} is null`),
    index("profile_photo_profile_id_idx").on(table.profileId),
    check(
      "profile_photo_position_check",
      sql`${table.position} between 1 and 3`,
    ),
    check(
      "profile_photo_content_type_check",
      sql`${table.contentType} in ('image/jpeg', 'image/png', 'image/webp')`,
    ),
    check(
      "profile_photo_byte_size_check",
      sql`${table.byteSize} between 1 and 5242880`,
    ),
    check(
      "profile_photo_checksum_check",
      sql`length(${table.checksumSha256}) = 64`,
    ),
  ],
);

export const profileRevisionPhoto = pgTable(
  "profile_revision_photo",
  {
    revisionId: text("revision_id")
      .notNull()
      .references(() => profileRevision.id, { onDelete: "cascade" }),
    photoId: text("photo_id")
      .notNull()
      .references(() => profilePhoto.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.revisionId, table.photoId] }),
    uniqueIndex("profile_revision_photo_position_unique").on(
      table.revisionId,
      table.position,
    ),
    check(
      "profile_revision_photo_position_check",
      sql`${table.position} between 1 and 3`,
    ),
  ],
);

export const profileReview = pgTable(
  "profile_review",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "cascade" }),
    revisionId: text("revision_id")
      .notNull()
      .references(() => profileRevision.id, { onDelete: "restrict" }),
    reviewerId: text("reviewer_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    decision: text("decision").notNull(),
    memberMessage: text("member_message"),
    internalReason: text("internal_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("profile_review_profile_id_idx").on(table.profileId),
    index("profile_review_revision_id_idx").on(table.revisionId),
    index("profile_review_reviewer_id_idx").on(table.reviewerId),
    check(
      "profile_review_decision_check",
      sql`${table.decision} in ('under_review', 'approved', 'changes_requested', 'rejected')`,
    ),
  ],
);

export const adminNote = pgTable(
  "admin_note",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("admin_note_profile_id_idx").on(table.profileId),
    check(
      "admin_note_body_length_check",
      sql`length(${table.body}) between 1 and 2000`,
    ),
  ],
);

export const auditEvent = pgTable(
  "audit_event",
  {
    id: text("id").primaryKey(),
    actorUserId: text("actor_user_id")
      .references(() => user.id, { onDelete: "restrict" }),
    actorKind: text("actor_kind").default("user").notNull(),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("audit_event_actor_idx").on(table.actorUserId),
    index("audit_event_target_idx").on(table.targetType, table.targetId),
    index("audit_event_created_at_idx").on(table.createdAt),
    check(
      "audit_event_target_type_check",
      sql`${table.targetType} in ('profile', 'account', 'admin_note', 'proposal', 'candidate_exclusion', 'notification', 'connection', 'consent', 'payment', 'payment_event', 'refund', 'contact_access', 'feedback', 'report', 'moderation_case', 'evidence', 'sanction', 'block', 'support', 'deletion', 'export', 'operational_job', 'lifecycle')`,
    ),
    check(
      "audit_event_actor_check",
      sql`(${table.actorKind} = 'user' and ${table.actorUserId} is not null) or (${table.actorKind} = 'system' and ${table.actorUserId} is null)`,
    ),
  ],
);

export const matchingPause = pgTable(
  "matching_pause",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "cascade" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    reason: text("reason").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    resumedAt: timestamp("resumed_at", { withTimezone: true }),
  },
  (table) => [
    index("matching_pause_profile_id_idx").on(table.profileId),
    check(
      "matching_pause_reason_length_check",
      sql`length(${table.reason}) between 1 and 500`,
    ),
  ],
);

export const memberProfileRelations = relations(
  memberProfile,
  ({ one, many }) => ({
    user: one(user, {
      fields: [memberProfile.userId],
      references: [user.id],
    }),
    revisions: many(profileRevision),
    photos: many(profilePhoto),
    reviews: many(profileReview),
    notes: many(adminNote),
    pauses: many(matchingPause),
  }),
);

export const profileRevisionRelations = relations(
  profileRevision,
  ({ one, many }) => ({
    profile: one(memberProfile, {
      fields: [profileRevision.profileId],
      references: [memberProfile.id],
    }),
    sections: many(profileSection),
    photos: many(profileRevisionPhoto),
    reviews: many(profileReview),
  }),
);

export const profileSectionRelations = relations(profileSection, ({ one }) => ({
  revision: one(profileRevision, {
    fields: [profileSection.revisionId],
    references: [profileRevision.id],
  }),
}));

export const profilePhotoRelations = relations(profilePhoto, ({ one, many }) => ({
  profile: one(memberProfile, {
    fields: [profilePhoto.profileId],
    references: [memberProfile.id],
  }),
  revisionSnapshots: many(profileRevisionPhoto),
}));

export const profileRevisionPhotoRelations = relations(
  profileRevisionPhoto,
  ({ one }) => ({
    revision: one(profileRevision, {
      fields: [profileRevisionPhoto.revisionId],
      references: [profileRevision.id],
    }),
    photo: one(profilePhoto, {
      fields: [profileRevisionPhoto.photoId],
      references: [profilePhoto.id],
    }),
  }),
);

export const profileReviewRelations = relations(profileReview, ({ one }) => ({
  profile: one(memberProfile, {
    fields: [profileReview.profileId],
    references: [memberProfile.id],
  }),
  revision: one(profileRevision, {
    fields: [profileReview.revisionId],
    references: [profileRevision.id],
  }),
  reviewer: one(user, {
    fields: [profileReview.reviewerId],
    references: [user.id],
  }),
}));

export const adminNoteRelations = relations(adminNote, ({ one }) => ({
  profile: one(memberProfile, {
    fields: [adminNote.profileId],
    references: [memberProfile.id],
  }),
  author: one(user, {
    fields: [adminNote.authorId],
    references: [user.id],
  }),
}));

export const matchingPauseRelations = relations(matchingPause, ({ one }) => ({
  profile: one(memberProfile, {
    fields: [matchingPause.profileId],
    references: [memberProfile.id],
  }),
  actor: one(user, {
    fields: [matchingPause.actorUserId],
    references: [user.id],
  }),
}));
