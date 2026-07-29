import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import {
  connectionParticipant,
  introductionConnection,
} from "./connection";
import { introductionProposal } from "./matching";
import { memberProfile } from "./profile";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

export const feedbackRequest = pgTable(
  "feedback_request",
  {
    id: text("id").primaryKey(),
    connectionId: text("connection_id")
      .notNull()
      .references(() => introductionConnection.id, { onDelete: "restrict" }),
    proposalId: text("proposal_id")
      .notNull()
      .references(() => introductionProposal.id, { onDelete: "restrict" }),
    participantProfileId: text("participant_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "restrict" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    checkpoint: text("checkpoint").notNull(),
    state: text("state").default("pending").notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    skippedAt: timestamp("skipped_at", { withTimezone: true }),
    lastRemindedAt: timestamp("last_reminded_at", { withTimezone: true }),
    reminderCount: integer("reminder_count").default(0).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("feedback_request_subject_checkpoint_unique").on(
      table.connectionId,
      table.participantProfileId,
      table.checkpoint,
    ),
    index("feedback_request_user_due_idx").on(
      table.userId,
      table.state,
      table.dueAt,
    ),
    index("feedback_request_due_idx").on(table.state, table.dueAt),
    check(
      "feedback_request_checkpoint_check",
      sql`${table.checkpoint} in ('initial_conversation', 'first_meeting', 'relationship_outcome')`,
    ),
    check(
      "feedback_request_state_check",
      sql`${table.state} in ('pending', 'completed', 'skipped')`,
    ),
    check(
      "feedback_request_reminder_count_check",
      sql`${table.reminderCount} >= 0`,
    ),
  ],
);

export const introductionFeedback = pgTable(
  "introduction_feedback",
  {
    id: text("id").primaryKey(),
    requestId: text("request_id")
      .notNull()
      .references(() => feedbackRequest.id, { onDelete: "restrict" }),
    connectionId: text("connection_id")
      .notNull()
      .references(() => introductionConnection.id, { onDelete: "restrict" }),
    proposalId: text("proposal_id")
      .notNull()
      .references(() => introductionProposal.id, { onDelete: "restrict" }),
    participantProfileId: text("participant_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "restrict" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    currentRevisionNumber: integer("current_revision_number")
      .default(1)
      .notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("introduction_feedback_request_unique").on(table.requestId),
    index("introduction_feedback_user_idx").on(table.userId),
    index("introduction_feedback_proposal_idx").on(table.proposalId),
    check(
      "introduction_feedback_revision_positive_check",
      sql`${table.currentRevisionNumber} > 0`,
    ),
  ],
);

export const feedbackRevision = pgTable(
  "feedback_revision",
  {
    id: text("id").primaryKey(),
    feedbackId: text("feedback_id")
      .notNull()
      .references(() => introductionFeedback.id, { onDelete: "restrict" }),
    revisionNumber: integer("revision_number").notNull(),
    answers: jsonb("answers").$type<Record<string, unknown>>().notNull(),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("feedback_revision_number_unique").on(
      table.feedbackId,
      table.revisionNumber,
    ),
    index("feedback_revision_feedback_idx").on(table.feedbackId),
    check(
      "feedback_revision_positive_check",
      sql`${table.revisionNumber} > 0`,
    ),
  ],
);

export const memberReport = pgTable(
  "member_report",
  {
    id: text("id").primaryKey(),
    reporterUserId: text("reporter_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    reporterProfileId: text("reporter_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "restrict" }),
    reportedProfileId: text("reported_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "restrict" }),
    proposalId: text("proposal_id")
      .notNull()
      .references(() => introductionProposal.id, { onDelete: "restrict" }),
    connectionId: text("connection_id")
      .notNull()
      .references(() => introductionConnection.id, { onDelete: "restrict" }),
    category: text("category").notNull(),
    severity: text("severity").notNull(),
    description: text("description").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }),
    contactOngoing: boolean("contact_ongoing").default(false).notNull(),
    currentlyUnsafe: boolean("currently_unsafe").default(false).notNull(),
    wantsBlock: boolean("wants_block").default(false).notNull(),
    wantsSupportContact: boolean("wants_support_contact")
      .default(false)
      .notNull(),
    details: jsonb("details").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("member_report_reporter_idx").on(
      table.reporterUserId,
      table.createdAt,
    ),
    index("member_report_reported_idx").on(
      table.reportedProfileId,
      table.createdAt,
    ),
    index("member_report_severity_idx").on(
      table.severity,
      table.createdAt,
    ),
    check(
      "member_report_category_check",
      sql`${table.category} in ('profile_or_photo_mismatch', 'lost_contact', 'cancelled_meeting', 'no_show', 'harassment', 'insult_or_threat', 'unwanted_sexual_behavior', 'money_request_or_scam', 'impersonation', 'privacy_violation', 'off_platform_solicitation', 'physical_threat_or_emergency', 'other')`,
    ),
    check(
      "member_report_severity_check",
      sql`${table.severity} in ('low', 'medium', 'high', 'urgent')`,
    ),
    check(
      "member_report_description_check",
      sql`length(${table.description}) between 20 and 5000`,
    ),
    check(
      "member_report_distinct_profiles_check",
      sql`${table.reporterProfileId} <> ${table.reportedProfileId}`,
    ),
  ],
);

export const reportEvidence = pgTable(
  "report_evidence",
  {
    id: text("id").primaryKey(),
    reportId: text("report_id")
      .notNull()
      .references(() => memberReport.id, { onDelete: "restrict" }),
    uploaderUserId: text("uploader_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    storageKey: text("storage_key").notNull(),
    contentType: text("content_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    checksumSha256: text("checksum_sha256").notNull(),
    scanStatus: text("scan_status").default("pending").notNull(),
    sanitized: boolean("sanitized").default(false).notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("report_evidence_storage_key_unique").on(table.storageKey),
    index("report_evidence_report_idx").on(table.reportId),
    index("report_evidence_scan_status_idx").on(table.scanStatus),
    check(
      "report_evidence_content_type_check",
      sql`${table.contentType} in ('image/jpeg', 'image/png', 'application/pdf')`,
    ),
    check(
      "report_evidence_byte_size_check",
      sql`${table.byteSize} between 1 and 20971520`,
    ),
    check(
      "report_evidence_checksum_check",
      sql`length(${table.checksumSha256}) = 64`,
    ),
    check(
      "report_evidence_scan_status_check",
      sql`${table.scanStatus} in ('pending', 'clean', 'rejected', 'failed', 'not_required')`,
    ),
  ],
);

export const moderationCase = pgTable(
  "moderation_case",
  {
    id: text("id").primaryKey(),
    reportId: text("report_id")
      .notNull()
      .references(() => memberReport.id, { onDelete: "restrict" }),
    status: text("status").default("new").notNull(),
    severity: text("severity").notNull(),
    assignedToUserId: text("assigned_to_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    firstViewedAt: timestamp("first_viewed_at", { withTimezone: true }),
    assignedAt: timestamp("assigned_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolution: text("resolution"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("moderation_case_report_unique").on(table.reportId),
    index("moderation_case_queue_idx").on(
      table.status,
      table.severity,
      table.createdAt,
    ),
    index("moderation_case_assignee_idx").on(
      table.assignedToUserId,
      table.status,
    ),
    check(
      "moderation_case_status_check",
      sql`${table.status} in ('new', 'triaged', 'awaiting_information', 'under_review', 'action_required', 'resolved', 'dismissed', 'escalated', 'reopened')`,
    ),
    check(
      "moderation_case_severity_check",
      sql`${table.severity} in ('low', 'medium', 'high', 'urgent')`,
    ),
    check(
      "moderation_case_resolution_check",
      sql`${table.resolution} is null or length(${table.resolution}) between 10 and 3000`,
    ),
  ],
);

export const moderationCaseEvent = pgTable(
  "moderation_case_event",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => moderationCase.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    actorKind: text("actor_kind").default("user").notNull(),
    eventType: text("event_type").notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status"),
    memberVisible: boolean("member_visible").default(false).notNull(),
    message: text("message"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("moderation_case_event_case_idx").on(table.caseId, table.createdAt),
    check(
      "moderation_case_event_actor_check",
      sql`(${table.actorKind} = 'user' and ${table.actorUserId} is not null) or (${table.actorKind} = 'system' and ${table.actorUserId} is null)`,
    ),
    check(
      "moderation_case_event_message_check",
      sql`${table.message} is null or length(${table.message}) between 1 and 5000`,
    ),
  ],
);

export const evidenceAccessLedger = pgTable(
  "evidence_access_ledger",
  {
    id: text("id").primaryKey(),
    evidenceId: text("evidence_id")
      .notNull()
      .references(() => reportEvidence.id, { onDelete: "restrict" }),
    caseId: text("case_id")
      .notNull()
      .references(() => moderationCase.id, { onDelete: "restrict" }),
    viewerUserId: text("viewer_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    viewerRole: text("viewer_role").notNull(),
    accessKind: text("access_kind").notNull(),
    requestMetadata: jsonb("request_metadata")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("evidence_access_evidence_idx").on(
      table.evidenceId,
      table.createdAt,
    ),
    index("evidence_access_viewer_idx").on(
      table.viewerUserId,
      table.createdAt,
    ),
    check(
      "evidence_access_role_check",
      sql`${table.viewerRole} in ('member', 'operator', 'admin')`,
    ),
    check(
      "evidence_access_kind_check",
      sql`${table.accessKind} in ('reporter_view', 'staff_view')`,
    ),
  ],
);

export const memberSanction = pgTable(
  "member_sanction",
  {
    id: text("id").primaryKey(),
    targetUserId: text("target_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    targetProfileId: text("target_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "restrict" }),
    caseId: text("case_id").references(() => moderationCase.id, {
      onDelete: "restrict",
    }),
    action: text("action").notNull(),
    status: text("status").default("active").notNull(),
    reason: text("reason").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    priorAccountStatus: text("prior_account_status").notNull(),
    priorProfileStatus: text("prior_profile_status").notNull(),
    appliedByUserId: text("applied_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    reversedAt: timestamp("reversed_at", { withTimezone: true }),
    reversedByUserId: text("reversed_by_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    reversalReason: text("reversal_reason"),
    ...timestamps,
  },
  (table) => [
    index("member_sanction_target_idx").on(
      table.targetUserId,
      table.status,
      table.expiresAt,
    ),
    index("member_sanction_case_idx").on(table.caseId),
    uniqueIndex("member_sanction_active_action_unique")
      .on(table.targetProfileId, table.action)
      .where(sql`${table.status} = 'active'`),
    check(
      "member_sanction_action_check",
      sql`${table.action} in ('warning', 'matching_pause', 'temporary_suspension', 'permanent_ban', 'profile_changes_required', 'payment_or_support_review', 'no_action')`,
    ),
    check(
      "member_sanction_status_check",
      sql`${table.status} in ('active', 'expired', 'reversed')`,
    ),
    check(
      "member_sanction_prior_account_check",
      sql`${table.priorAccountStatus} in ('active', 'suspended', 'deleted')`,
    ),
    check(
      "member_sanction_prior_profile_check",
      sql`${table.priorProfileStatus} in ('draft', 'submitted', 'under_review', 'changes_requested', 'approved', 'rejected', 'paused')`,
    ),
    check(
      "member_sanction_reason_check",
      sql`length(${table.reason}) between 10 and 2000`,
    ),
    check(
      "member_sanction_reversal_check",
      sql`${table.reversalReason} is null or length(${table.reversalReason}) between 10 and 2000`,
    ),
  ],
);

export const supportRequest = pgTable(
  "support_request",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    category: text("category").notNull(),
    status: text("status").default("submitted").notNull(),
    subject: text("subject").notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index("support_request_user_idx").on(table.userId, table.createdAt),
    index("support_request_queue_idx").on(table.status, table.updatedAt),
    check(
      "support_request_category_check",
      sql`${table.category} in ('payment_and_refund', 'contact_release', 'profile_and_verification', 'introduction_result', 'report_and_safety', 'privacy_and_deletion', 'other')`,
    ),
    check(
      "support_request_status_check",
      sql`${table.status} in ('submitted', 'in_review', 'waiting_for_member', 'resolved', 'closed')`,
    ),
    check(
      "support_request_subject_check",
      sql`length(${table.subject}) between 5 and 200`,
    ),
  ],
);

export const supportMessage = pgTable(
  "support_message",
  {
    id: text("id").primaryKey(),
    requestId: text("request_id")
      .notNull()
      .references(() => supportRequest.id, { onDelete: "restrict" }),
    authorUserId: text("author_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    authorRole: text("author_role").notNull(),
    kind: text("kind").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("support_message_request_idx").on(table.requestId, table.createdAt),
    check(
      "support_message_author_role_check",
      sql`${table.authorRole} in ('member', 'operator', 'admin')`,
    ),
    check(
      "support_message_kind_check",
      sql`${table.kind} in ('member_message', 'staff_reply', 'internal_note')`,
    ),
    check(
      "support_message_body_check",
      sql`length(${table.body}) between 5 and 5000`,
    ),
  ],
);

export const deletionRequest = pgTable(
  "deletion_request",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    status: text("status").default("requested").notNull(),
    reason: text("reason"),
    requestedAt: timestamp("requested_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    eligibleAt: timestamp("eligible_at", { withTimezone: true }).notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("deletion_request_user_unique").on(table.userId),
    index("deletion_request_status_eligible_idx").on(
      table.status,
      table.eligibleAt,
    ),
    check(
      "deletion_request_status_check",
      sql`${table.status} in ('requested', 'scheduled', 'anonymized', 'cancelled', 'rejected')`,
    ),
    check(
      "deletion_request_reason_check",
      sql`${table.reason} is null or length(${table.reason}) between 1 and 1000`,
    ),
  ],
);

export const dataLifecycleEvent = pgTable(
  "data_lifecycle_event",
  {
    id: text("id").primaryKey(),
    deletionRequestId: text("deletion_request_id").references(
      () => deletionRequest.id,
      { onDelete: "restrict" },
    ),
    subjectUserId: text("subject_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    actorKind: text("actor_kind").default("system").notNull(),
    action: text("action").notNull(),
    category: text("category").notNull(),
    details: jsonb("details").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("data_lifecycle_subject_idx").on(
      table.subjectUserId,
      table.createdAt,
    ),
    check(
      "data_lifecycle_actor_check",
      sql`(${table.actorKind} = 'user' and ${table.actorUserId} is not null) or (${table.actorKind} = 'system' and ${table.actorUserId} is null)`,
    ),
    check(
      "data_lifecycle_category_check",
      sql`${table.category} in ('authentication', 'profile_and_photos', 'introduction_snapshots', 'payments_and_refunds', 'contact_access', 'feedback', 'safety', 'audit')`,
    ),
  ],
);

export const dataExportRequest = pgTable(
  "data_export_request",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    status: text("status").default("queued").notNull(),
    storageKey: text("storage_key"),
    contentType: text("content_type").default("application/json").notNull(),
    byteSize: integer("byte_size"),
    checksumSha256: text("checksum_sha256"),
    requestedAt: timestamp("requested_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    processingAt: timestamp("processing_at", { withTimezone: true }),
    readyAt: timestamp("ready_at", { withTimezone: true }),
    downloadExpiresAt: timestamp("download_expires_at", { withTimezone: true }),
    accessCount: integer("access_count").default(0).notNull(),
    lastAccessedAt: timestamp("last_accessed_at", { withTimezone: true }),
    failureCode: text("failure_code"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("data_export_storage_key_unique")
      .on(table.storageKey)
      .where(sql`${table.storageKey} is not null`),
    index("data_export_user_idx").on(table.userId, table.requestedAt),
    index("data_export_status_idx").on(table.status, table.requestedAt),
    check(
      "data_export_status_check",
      sql`${table.status} in ('queued', 'processing', 'ready', 'failed', 'expired')`,
    ),
    check(
      "data_export_content_type_check",
      sql`${table.contentType} = 'application/json'`,
    ),
    check(
      "data_export_access_count_check",
      sql`${table.accessCount} >= 0`,
    ),
  ],
);

export const operationalJob = pgTable(
  "operational_job",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    status: text("status").default("pending").notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().default({}).notNull(),
    runAfter: timestamp("run_after", { withTimezone: true })
      .defaultNow()
      .notNull(),
    attempts: integer("attempts").default(0).notNull(),
    maxAttempts: integer("max_attempts").default(5).notNull(),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    lockedBy: text("locked_by"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    failureReason: text("failure_reason"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("operational_job_dedupe_unique").on(table.dedupeKey),
    index("operational_job_claim_idx").on(
      table.status,
      table.runAfter,
      table.createdAt,
    ),
    check(
      "operational_job_type_check",
      sql`${table.type} in ('feedback_reminder', 'proposal_expiration', 'connection_expiration', 'refund_reconciliation', 'payment_event_reconciliation', 'notification_delivery', 'sanction_expiration', 'lifecycle_scan', 'export_generation')`,
    ),
    check(
      "operational_job_status_check",
      sql`${table.status} in ('pending', 'running', 'succeeded', 'failed', 'dead')`,
    ),
    check(
      "operational_job_attempts_check",
      sql`${table.attempts} >= 0 and ${table.maxAttempts} between 1 and 20`,
    ),
  ],
);

export const feedbackRequestRelations = relations(
  feedbackRequest,
  ({ one }) => ({
    connection: one(introductionConnection, {
      fields: [feedbackRequest.connectionId],
      references: [introductionConnection.id],
    }),
    participant: one(connectionParticipant, {
      fields: [
        feedbackRequest.connectionId,
        feedbackRequest.participantProfileId,
      ],
      references: [
        connectionParticipant.connectionId,
        connectionParticipant.memberProfileId,
      ],
    }),
  }),
);

export const introductionFeedbackRelations = relations(
  introductionFeedback,
  ({ one, many }) => ({
    request: one(feedbackRequest, {
      fields: [introductionFeedback.requestId],
      references: [feedbackRequest.id],
    }),
    revisions: many(feedbackRevision),
  }),
);

export const feedbackRevisionRelations = relations(
  feedbackRevision,
  ({ one }) => ({
    feedback: one(introductionFeedback, {
      fields: [feedbackRevision.feedbackId],
      references: [introductionFeedback.id],
    }),
  }),
);

export const memberReportRelations = relations(
  memberReport,
  ({ one, many }) => ({
    moderationCase: one(moderationCase, {
      fields: [memberReport.id],
      references: [moderationCase.reportId],
    }),
    evidence: many(reportEvidence),
  }),
);

export const reportEvidenceRelations = relations(
  reportEvidence,
  ({ one, many }) => ({
    report: one(memberReport, {
      fields: [reportEvidence.reportId],
      references: [memberReport.id],
    }),
    accessLedger: many(evidenceAccessLedger),
  }),
);

export const moderationCaseRelations = relations(
  moderationCase,
  ({ one, many }) => ({
    report: one(memberReport, {
      fields: [moderationCase.reportId],
      references: [memberReport.id],
    }),
    events: many(moderationCaseEvent),
    sanctions: many(memberSanction),
  }),
);

export const supportRequestRelations = relations(
  supportRequest,
  ({ many }) => ({
    messages: many(supportMessage),
  }),
);
