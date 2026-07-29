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

export const introductionConnection = pgTable(
  "introduction_connection",
  {
    id: text("id").primaryKey(),
    proposalId: text("proposal_id")
      .notNull()
      .references(() => introductionProposal.id, { onDelete: "restrict" }),
    status: text("status").default("awaiting_contact_consent").notNull(),
    paymentDeadline: timestamp("payment_deadline", { withTimezone: true }),
    bothConsentedAt: timestamp("both_consented_at", { withTimezone: true }),
    fullyPaidAt: timestamp("fully_paid_at", { withTimezone: true }),
    contactReleasedAt: timestamp("contact_released_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledReason: text("cancelled_reason"),
    internalNotes: text("internal_notes").default("").notNull(),
    escalatedAt: timestamp("escalated_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("introduction_connection_proposal_unique").on(table.proposalId),
    index("introduction_connection_status_idx").on(table.status),
    index("introduction_connection_deadline_idx").on(table.paymentDeadline),
    check(
      "introduction_connection_status_check",
      sql`${table.status} in ('awaiting_contact_consent', 'awaiting_payments', 'partially_paid', 'fully_paid', 'contact_revealed', 'payment_expired', 'cancellation_pending', 'refund_pending', 'refunded', 'cancelled')`,
    ),
    check(
      "introduction_connection_cancel_reason_check",
      sql`${table.cancelledReason} is null or length(${table.cancelledReason}) between 10 and 1000`,
    ),
    check(
      "introduction_connection_notes_check",
      sql`length(${table.internalNotes}) <= 4000`,
    ),
  ],
);

export const connectionParticipant = pgTable(
  "connection_participant",
  {
    connectionId: text("connection_id")
      .notNull()
      .references(() => introductionConnection.id, { onDelete: "cascade" }),
    memberProfileId: text("member_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "restrict" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    side: text("side").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.connectionId, table.memberProfileId] }),
    uniqueIndex("connection_participant_side_unique").on(
      table.connectionId,
      table.side,
    ),
    uniqueIndex("connection_participant_user_unique").on(
      table.connectionId,
      table.userId,
    ),
    index("connection_participant_profile_idx").on(table.memberProfileId),
    index("connection_participant_user_idx").on(table.userId),
    check(
      "connection_participant_side_check",
      sql`${table.side} in ('a', 'b')`,
    ),
  ],
);

export const contactShareConsent = pgTable(
  "contact_share_consent",
  {
    id: text("id").primaryKey(),
    connectionId: text("connection_id")
      .notNull()
      .references(() => introductionConnection.id, { onDelete: "restrict" }),
    memberProfileId: text("member_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "restrict" }),
    contactMethod: text("contact_method")
      .default("verified_mobile")
      .notNull(),
    status: text("status").default("consented").notNull(),
    maskedValue: text("masked_value").notNull(),
    valueFingerprint: text("value_fingerprint").notNull(),
    consentTextVersion: text("consent_text_version").notNull(),
    consentedAt: timestamp("consented_at", { withTimezone: true }).notNull(),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("contact_share_consent_subject_unique").on(
      table.connectionId,
      table.memberProfileId,
      table.contactMethod,
    ),
    index("contact_share_consent_connection_idx").on(table.connectionId),
    check(
      "contact_share_consent_method_check",
      sql`${table.contactMethod} in ('verified_mobile')`,
    ),
    check(
      "contact_share_consent_status_check",
      sql`${table.status} in ('consented', 'withdrawn')`,
    ),
    check(
      "contact_share_consent_fingerprint_check",
      sql`length(${table.valueFingerprint}) = 64`,
    ),
  ],
);

export const paymentObligation = pgTable(
  "payment_obligation",
  {
    id: text("id").primaryKey(),
    connectionId: text("connection_id")
      .notNull()
      .references(() => introductionConnection.id, { onDelete: "restrict" }),
    participantProfileId: text("participant_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "restrict" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    provider: text("provider").notNull(),
    state: text("state").default("pending").notNull(),
    currency: text("currency").notNull(),
    amount: integer("amount").notNull(),
    proposalId: text("proposal_id")
      .notNull()
      .references(() => introductionProposal.id, { onDelete: "restrict" }),
    productDescription: text("product_description").notNull(),
    paymentDeadline: timestamp("payment_deadline", {
      withTimezone: true,
    }).notNull(),
    providerPaymentKey: text("provider_payment_key"),
    providerStatus: text("provider_status"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    lastFailureCode: text("last_failure_code"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("payment_obligation_participant_unique").on(
      table.connectionId,
      table.participantProfileId,
    ),
    uniqueIndex("payment_obligation_payment_key_unique")
      .on(table.providerPaymentKey)
      .where(sql`${table.providerPaymentKey} is not null`),
    index("payment_obligation_user_idx").on(table.userId),
    index("payment_obligation_state_idx").on(table.state),
    index("payment_obligation_deadline_idx").on(table.paymentDeadline),
    check(
      "payment_obligation_provider_check",
      sql`${table.provider} in ('fake', 'toss')`,
    ),
    check(
      "payment_obligation_state_check",
      sql`${table.state} in ('pending', 'processing', 'paid', 'failed', 'cancelled', 'refund_pending', 'refunded')`,
    ),
    check(
      "payment_obligation_currency_check",
      sql`${table.currency} = 'KRW'`,
    ),
    check("payment_obligation_amount_check", sql`${table.amount} > 0`),
  ],
);

export const paymentAttempt = pgTable(
  "payment_attempt",
  {
    id: text("id").primaryKey(),
    obligationId: text("obligation_id")
      .notNull()
      .references(() => paymentObligation.id, { onDelete: "restrict" }),
    provider: text("provider").notNull(),
    orderId: text("order_id").notNull(),
    state: text("state").default("created").notNull(),
    expectedCurrency: text("expected_currency").notNull(),
    expectedAmount: integer("expected_amount").notNull(),
    providerPaymentKey: text("provider_payment_key"),
    providerStatus: text("provider_status"),
    failureCode: text("failure_code"),
    confirmationIdempotencyKey: text(
      "confirmation_idempotency_key",
    ).notNull(),
    initiatedAt: timestamp("initiated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("payment_attempt_order_id_unique").on(table.orderId),
    uniqueIndex("payment_attempt_confirmation_idempotency_unique").on(
      table.confirmationIdempotencyKey,
    ),
    uniqueIndex("payment_attempt_payment_key_unique")
      .on(table.providerPaymentKey)
      .where(sql`${table.providerPaymentKey} is not null`),
    index("payment_attempt_obligation_idx").on(table.obligationId),
    index("payment_attempt_state_idx").on(table.state),
    check(
      "payment_attempt_provider_check",
      sql`${table.provider} in ('fake', 'toss')`,
    ),
    check(
      "payment_attempt_state_check",
      sql`${table.state} in ('created', 'requested', 'confirming', 'succeeded', 'failed', 'cancelled', 'expired')`,
    ),
    check(
      "payment_attempt_currency_check",
      sql`${table.expectedCurrency} = 'KRW'`,
    ),
    check("payment_attempt_amount_check", sql`${table.expectedAmount} > 0`),
  ],
);

export const paymentEvent = pgTable(
  "payment_event",
  {
    id: text("id").primaryKey(),
    provider: text("provider").notNull(),
    providerEventId: text("provider_event_id").notNull(),
    eventType: text("event_type").notNull(),
    orderId: text("order_id"),
    providerPaymentKey: text("provider_payment_key"),
    status: text("status").default("received").notNull(),
    summary: jsonb("summary").$type<Record<string, unknown>>().default({}).notNull(),
    failureCode: text("failure_code"),
    retryCount: integer("retry_count").default(0).notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("payment_event_provider_event_unique").on(
      table.provider,
      table.providerEventId,
    ),
    index("payment_event_status_idx").on(table.status),
    index("payment_event_order_idx").on(table.orderId),
    check(
      "payment_event_provider_check",
      sql`${table.provider} in ('fake', 'toss')`,
    ),
    check(
      "payment_event_status_check",
      sql`${table.status} in ('received', 'processed', 'ignored', 'failed')`,
    ),
    check("payment_event_retry_check", sql`${table.retryCount} >= 0`),
  ],
);

export const refundRequest = pgTable(
  "refund_request",
  {
    id: text("id").primaryKey(),
    obligationId: text("obligation_id")
      .notNull()
      .references(() => paymentObligation.id, { onDelete: "restrict" }),
    provider: text("provider").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    kind: text("kind").notNull(),
    status: text("status").default("requested").notNull(),
    reason: text("reason").notNull(),
    amount: integer("amount").notNull(),
    currency: text("currency").notNull(),
    requestedByUserId: text("requested_by_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    actorKind: text("actor_kind").notNull(),
    providerTransactionKey: text("provider_transaction_key"),
    requestedAt: timestamp("requested_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    processingAt: timestamp("processing_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    failureCode: text("failure_code"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("refund_request_obligation_unique").on(table.obligationId),
    uniqueIndex("refund_request_idempotency_unique").on(table.idempotencyKey),
    index("refund_request_status_idx").on(table.status),
    check(
      "refund_request_provider_check",
      sql`${table.provider} in ('fake', 'toss')`,
    ),
    check(
      "refund_request_kind_check",
      sql`${table.kind} in ('automatic_expiry', 'consent_withdrawal', 'staff_cancellation', 'duplicate_payment', 'late_payment', 'exceptional')`,
    ),
    check(
      "refund_request_status_check",
      sql`${table.status} in ('requested', 'processing', 'completed', 'failed')`,
    ),
    check(
      "refund_request_actor_check",
      sql`(${table.actorKind} = 'system' and ${table.requestedByUserId} is null) or (${table.actorKind} = 'admin' and ${table.requestedByUserId} is not null)`,
    ),
    check(
      "refund_request_reason_check",
      sql`length(${table.reason}) between 10 and 1000`,
    ),
    check("refund_request_amount_check", sql`${table.amount} > 0`),
    check("refund_request_currency_check", sql`${table.currency} = 'KRW'`),
  ],
);

export const contactAccessLedger = pgTable(
  "contact_access_ledger",
  {
    id: text("id").primaryKey(),
    proposalId: text("proposal_id")
      .notNull()
      .references(() => introductionProposal.id, { onDelete: "restrict" }),
    connectionId: text("connection_id")
      .notNull()
      .references(() => introductionConnection.id, { onDelete: "restrict" }),
    viewerUserId: text("viewer_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    otherParticipantProfileId: text("other_participant_profile_id")
      .notNull()
      .references(() => memberProfile.id, { onDelete: "restrict" }),
    accessType: text("access_type").default("verified_mobile").notNull(),
    accessKind: text("access_kind").notNull(),
    requestMetadata: jsonb("request_metadata")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("contact_access_connection_idx").on(
      table.connectionId,
      table.createdAt,
    ),
    index("contact_access_viewer_idx").on(
      table.viewerUserId,
      table.createdAt,
    ),
    uniqueIndex("contact_access_first_reveal_unique")
      .on(table.connectionId, table.viewerUserId)
      .where(sql`${table.accessKind} = 'first_reveal'`),
    check(
      "contact_access_type_check",
      sql`${table.accessType} in ('verified_mobile')`,
    ),
    check(
      "contact_access_kind_check",
      sql`${table.accessKind} in ('first_reveal', 'repeat_access')`,
    ),
  ],
);

export const paymentActionRateLimit = pgTable(
  "payment_action_rate_limit",
  {
    key: text("key").primaryKey(),
    count: integer("count").notNull(),
    windowStartedAt: timestamp("window_started_at", {
      withTimezone: true,
    }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check("payment_action_rate_limit_count_check", sql`${table.count} > 0`),
  ],
);

export const introductionConnectionRelations = relations(
  introductionConnection,
  ({ one, many }) => ({
    proposal: one(introductionProposal, {
      fields: [introductionConnection.proposalId],
      references: [introductionProposal.id],
    }),
    participants: many(connectionParticipant),
    consents: many(contactShareConsent),
    obligations: many(paymentObligation),
    contactAccesses: many(contactAccessLedger),
  }),
);

export const connectionParticipantRelations = relations(
  connectionParticipant,
  ({ one }) => ({
    connection: one(introductionConnection, {
      fields: [connectionParticipant.connectionId],
      references: [introductionConnection.id],
    }),
    profile: one(memberProfile, {
      fields: [connectionParticipant.memberProfileId],
      references: [memberProfile.id],
    }),
    user: one(user, {
      fields: [connectionParticipant.userId],
      references: [user.id],
    }),
  }),
);

export const contactShareConsentRelations = relations(
  contactShareConsent,
  ({ one }) => ({
    connection: one(introductionConnection, {
      fields: [contactShareConsent.connectionId],
      references: [introductionConnection.id],
    }),
  }),
);

export const paymentObligationRelations = relations(
  paymentObligation,
  ({ one, many }) => ({
    connection: one(introductionConnection, {
      fields: [paymentObligation.connectionId],
      references: [introductionConnection.id],
    }),
    attempts: many(paymentAttempt),
    refunds: many(refundRequest),
  }),
);

export const paymentAttemptRelations = relations(paymentAttempt, ({ one }) => ({
  obligation: one(paymentObligation, {
    fields: [paymentAttempt.obligationId],
    references: [paymentObligation.id],
  }),
}));

export const refundRequestRelations = relations(refundRequest, ({ one }) => ({
  obligation: one(paymentObligation, {
    fields: [refundRequest.obligationId],
    references: [paymentObligation.id],
  }),
}));
