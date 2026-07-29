import "server-only";

import { createHmac, randomUUID } from "node:crypto";

import {
  and,
  asc,
  desc,
  eq,
  inArray,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";

import { getServerEnv } from "@/config/env";
import { getProductConfig } from "@/config/product";
import { db } from "@/db/client";
import {
  auditEvent,
  connectionParticipant,
  contactAccessLedger,
  contactShareConsent,
  introductionConnection,
  introductionParticipant,
  introductionProposal,
  introductionSnapshot,
  memberProfile,
  notification,
  notificationOutbox,
  paymentActionRateLimit,
  paymentAttempt,
  paymentEvent,
  paymentObligation,
  refundRequest,
  user,
} from "@/db/schema";
import type { AppRole } from "@/features/auth/guard";
import { scheduleFeedbackRequestsInTransaction } from "@/features/feedback/scheduler";
import { isStaffRole } from "@/features/profile/policy";
import { getMatchingConfig } from "@/features/matching/config";

import { getConnectionConfig } from "./config";
import {
  CONTACT_CONSENT_TEXT_VERSION,
  contactFingerprint,
  maskVerifiedMobile,
} from "./contact";
import {
  afterAllRefundsCompleted,
  afterBothContactConsents,
  afterConsentWithdrawal,
  afterContactAccess,
  afterPaymentDeadline,
  afterStaffCancellation,
  afterVerifiedPayment,
  beginPaymentProcessing,
  beginRefund,
  completeRefund,
  completeVerifiedPayment,
  failPayment,
} from "./state-machine";
import type {
  ConnectionStatus,
  PaymentObligationState,
  RefundKind,
} from "./types";
import {
  buildFakePaymentKey,
  getPaymentProvider,
  PaymentProviderError,
  type FakePaymentScenario,
  type FakeRefundScenario,
  type VerifiedProviderPayment,
} from "./providers";

type DatabaseTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

type PaymentNotificationType =
  | "contact_consent_required"
  | "payment_available"
  | "payment_confirmed"
  | "connection_completed"
  | "payment_deadline_approaching"
  | "connection_payment_closed"
  | "refund_initiated"
  | "refund_completed"
  | "refund_support_required";

type Actor =
  | { kind: "user"; userId: string }
  | { kind: "system"; userId?: never };

async function writeAudit(
  tx: DatabaseTransaction,
  input: {
    actor: Actor;
    action: string;
    targetType:
      | "connection"
      | "consent"
      | "payment"
      | "payment_event"
      | "refund"
      | "contact_access";
    targetId: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await tx.insert(auditEvent).values({
    id: randomUUID(),
    actorUserId: input.actor.kind === "user" ? input.actor.userId : null,
    actorKind: input.actor.kind,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    metadata: input.metadata ?? {},
  });
}

async function createConnectionNotification(
  tx: DatabaseTransaction,
  input: {
    userId: string;
    proposalId: string;
    type: PaymentNotificationType;
    title: string;
    body: string;
    dedupeKey: string;
  },
): Promise<void> {
  const externalEnabled =
    getMatchingConfig().PROPOSAL_EXTERNAL_NOTIFICATIONS_ENABLED;
  await tx
    .insert(notification)
    .values({
      id: randomUUID(),
      userId: input.userId,
      proposalId: input.proposalId,
      type: input.type,
      title: input.title,
      body: input.body,
      dedupeKey: input.dedupeKey,
    })
    .onConflictDoNothing({ target: notification.dedupeKey });
  await tx
    .insert(notificationOutbox)
    .values({
      id: randomUUID(),
      userId: input.userId,
      proposalId: input.proposalId,
      eventType: input.type,
      dedupeKey: input.dedupeKey,
      payload: { proposalId: input.proposalId },
      status: externalEnabled ? "pending" : "disabled",
      processedAt: null,
    })
    .onConflictDoNothing({ target: notificationOutbox.dedupeKey });
}

async function notifyConnectionParticipants(
  tx: DatabaseTransaction,
  input: {
    connectionId: string;
    proposalId: string;
    type: PaymentNotificationType;
    title: string;
    body: string;
    event: string;
  },
): Promise<void> {
  const participants = await tx
    .select({ userId: connectionParticipant.userId })
    .from(connectionParticipant)
    .where(eq(connectionParticipant.connectionId, input.connectionId));
  for (const participant of participants) {
    await createConnectionNotification(tx, {
      userId: participant.userId,
      proposalId: input.proposalId,
      type: input.type,
      title: input.title,
      body: input.body,
      dedupeKey: `connection:${input.connectionId}:${input.event}:${participant.userId}`,
    });
  }
}

async function lockConnection(
  tx: DatabaseTransaction,
  connectionId: string,
): Promise<void> {
  await tx.execute(
    sql`select id from introduction_connection where id = ${connectionId} for update`,
  );
}

async function rateLimitPaymentAction(
  tx: DatabaseTransaction,
  key: string,
  now = new Date(),
): Promise<void> {
  const windowMs = 10 * 60 * 1000;
  const max = 5;
  await tx
    .insert(paymentActionRateLimit)
    .values({ key, count: 1, windowStartedAt: now, updatedAt: now })
    .onConflictDoNothing({ target: paymentActionRateLimit.key });
  await tx.execute(
    sql`select key from payment_action_rate_limit where key = ${key} for update`,
  );
  const row = await tx.query.paymentActionRateLimit.findFirst({
    where: eq(paymentActionRateLimit.key, key),
  });
  if (!row) throw new Error("PAYMENT_RATE_LIMIT_UNAVAILABLE");
  if (now.getTime() - row.windowStartedAt.getTime() >= windowMs) {
    await tx
      .update(paymentActionRateLimit)
      .set({ count: 1, windowStartedAt: now, updatedAt: now })
      .where(eq(paymentActionRateLimit.key, key));
    return;
  }
  if (row.count >= max) throw new Error("PAYMENT_RATE_LIMITED");
  await tx
    .update(paymentActionRateLimit)
    .set({ count: row.count + 1, updatedAt: now })
    .where(eq(paymentActionRateLimit.key, key));
}

async function connectionParticipantsForProposal(
  tx: DatabaseTransaction,
  proposalId: string,
) {
  return tx
    .select({
      profileId: introductionParticipant.memberProfileId,
      side: introductionParticipant.side,
      userId: memberProfile.userId,
    })
    .from(introductionParticipant)
    .innerJoin(
      memberProfile,
      eq(memberProfile.id, introductionParticipant.memberProfileId),
    )
    .where(eq(introductionParticipant.proposalId, proposalId))
    .orderBy(asc(introductionParticipant.side));
}

export async function ensureConnectionForMutualProposal(
  tx: DatabaseTransaction,
  input: {
    proposalId: string;
    actor: Actor;
  },
): Promise<string> {
  const proposal = await tx.query.introductionProposal.findFirst({
    where: eq(introductionProposal.id, input.proposalId),
  });
  if (!proposal || proposal.status !== "mutually_accepted") {
    throw new Error("CONNECTION_REQUIRES_MUTUAL_ACCEPTANCE");
  }
  const existing = await tx.query.introductionConnection.findFirst({
    where: eq(introductionConnection.proposalId, proposal.id),
  });
  if (existing) return existing.id;

  const participants = await connectionParticipantsForProposal(tx, proposal.id);
  if (
    participants.length !== 2 ||
    participants.some((participant) => !["a", "b"].includes(participant.side))
  ) {
    throw new Error("CONNECTION_PARTICIPANTS_INVALID");
  }

  const connectionId = randomUUID();
  const inserted = await tx
    .insert(introductionConnection)
    .values({
      id: connectionId,
      proposalId: proposal.id,
      status: "awaiting_contact_consent",
    })
    .onConflictDoNothing({ target: introductionConnection.proposalId })
    .returning({ id: introductionConnection.id });
  const actualId =
    inserted[0]?.id ??
    (
      await tx.query.introductionConnection.findFirst({
        where: eq(introductionConnection.proposalId, proposal.id),
      })
    )?.id;
  if (!actualId) throw new Error("CONNECTION_CREATE_FAILED");
  if (inserted.length === 0) return actualId;

  await tx.insert(connectionParticipant).values(
    participants.map((participant) => ({
      connectionId: actualId,
      memberProfileId: participant.profileId,
      userId: participant.userId,
      side: participant.side,
    })),
  );
  await notifyConnectionParticipants(tx, {
    connectionId: actualId,
    proposalId: proposal.id,
    type: "contact_consent_required",
    title: "연락처 공유 동의가 필요해요",
    body: "두 분의 결제가 모두 완료된 뒤 인증된 휴대전화 번호를 공유할지 확인해주세요.",
    event: "contact-consent-required",
  });
  await writeAudit(tx, {
    actor: input.actor,
    action: "connection.created",
    targetType: "connection",
    targetId: actualId,
    metadata: { proposalId: proposal.id, participantCount: 2 },
  });
  return actualId;
}

export async function ensureConnectionForExistingMutualProposal(
  proposalId: string,
): Promise<string> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from introduction_proposal where id = ${proposalId} for update`,
    );
    return ensureConnectionForMutualProposal(tx, {
      proposalId,
      actor: { kind: "system" },
    });
  });
}

async function getOwnParticipant(
  tx: DatabaseTransaction,
  connectionId: string,
  actorUserId: string,
) {
  const participant = await tx.query.connectionParticipant.findFirst({
    where: and(
      eq(connectionParticipant.connectionId, connectionId),
      eq(connectionParticipant.userId, actorUserId),
    ),
  });
  if (!participant) throw new Error("CONNECTION_NOT_FOUND");
  return participant;
}

function memberStage(input: {
  status: ConnectionStatus;
  ownConsentStatus: string | null;
  ownPaymentState: PaymentObligationState | null;
}) {
  if (input.status === "awaiting_contact_consent") {
    return input.ownConsentStatus === "consented"
      ? ("consent_waiting" as const)
      : ("consent_required" as const);
  }
  if (["awaiting_payments", "partially_paid"].includes(input.status)) {
    return input.ownPaymentState === "paid"
      ? ("payment_waiting" as const)
      : ("payment_available" as const);
  }
  if (["fully_paid", "contact_revealed"].includes(input.status)) {
    return "contact_available" as const;
  }
  if (
    input.status === "refund_pending" &&
    ["paid", "refund_pending"].includes(input.ownPaymentState ?? "")
  ) {
    return "refund_processing" as const;
  }
  if (
    input.status === "refunded" &&
    input.ownPaymentState === "refunded"
  ) {
    return "refunded" as const;
  }
  return "closed" as const;
}

export async function getOwnConnectionByProposal(
  actorUserId: string,
  proposalId: string,
) {
  let connection = await db.query.introductionConnection.findFirst({
    where: eq(introductionConnection.proposalId, proposalId),
  });
  if (!connection) {
    const proposal = await db.query.introductionProposal.findFirst({
      where: eq(introductionProposal.id, proposalId),
    });
    if (!proposal || proposal.status !== "mutually_accepted") return null;
    await ensureConnectionForExistingMutualProposal(proposalId);
    connection = await db.query.introductionConnection.findFirst({
      where: eq(introductionConnection.proposalId, proposalId),
    });
  }
  if (!connection) return null;

  const [participant] = await db
    .select({
      profileId: connectionParticipant.memberProfileId,
      side: connectionParticipant.side,
      phoneNumber: user.phoneNumber,
      phoneVerified: user.phoneNumberVerified,
    })
    .from(connectionParticipant)
    .innerJoin(user, eq(user.id, connectionParticipant.userId))
    .where(
      and(
        eq(connectionParticipant.connectionId, connection.id),
        eq(connectionParticipant.userId, actorUserId),
      ),
    )
    .limit(1);
  if (!participant) return null;

  const [consent, obligation, snapshot] = await Promise.all([
    db.query.contactShareConsent.findFirst({
      where: and(
        eq(contactShareConsent.connectionId, connection.id),
        eq(contactShareConsent.memberProfileId, participant.profileId),
      ),
    }),
    db.query.paymentObligation.findFirst({
      where: and(
        eq(paymentObligation.connectionId, connection.id),
        eq(paymentObligation.userId, actorUserId),
      ),
    }),
    db.query.introductionSnapshot.findFirst({
      where: and(
        eq(introductionSnapshot.proposalId, proposalId),
        eq(introductionSnapshot.recipientProfileId, participant.profileId),
      ),
    }),
  ]);
  const ownConsentStatus = consent?.status ?? null;
  const ownPaymentState =
    (obligation?.state as PaymentObligationState | undefined) ?? null;

  return {
    connectionId: connection.id,
    proposalId,
    otherDisplayName: snapshot?.payload.displayName ?? "소개 상대",
    stage: memberStage({
      status: connection.status as ConnectionStatus,
      ownConsentStatus,
      ownPaymentState,
    }),
    maskedOwnPhone: maskVerifiedMobile(participant.phoneNumber),
    phoneVerified: participant.phoneVerified,
    ownConsentStatus,
    mayWithdrawConsent:
      ownConsentStatus === "consented" &&
      (connection.status === "awaiting_contact_consent" ||
        (["awaiting_payments", "partially_paid"].includes(
          connection.status,
        ) &&
          ["pending", "failed"].includes(ownPaymentState ?? ""))),
    ownPayment: obligation
      ? {
          state: ownPaymentState,
          amount: obligation.amount,
          currency: "KRW" as const,
          deadline: obligation.paymentDeadline,
          canPay:
            ["pending", "failed", "processing"].includes(obligation.state) &&
            ["awaiting_payments", "partially_paid"].includes(connection.status) &&
            new Date() < obligation.paymentDeadline,
        }
      : null,
  };
}

export async function recordOwnContactConsent(input: {
  actorUserId: string;
  proposalId: string;
}): Promise<void> {
  const config = getConnectionConfig();
  const env = getServerEnv();
  await db.transaction(async (tx) => {
    const connection = await tx.query.introductionConnection.findFirst({
      where: eq(introductionConnection.proposalId, input.proposalId),
    });
    if (!connection) throw new Error("CONNECTION_NOT_FOUND");
    await lockConnection(tx, connection.id);
    const locked = await tx.query.introductionConnection.findFirst({
      where: eq(introductionConnection.id, connection.id),
    });
    if (!locked || locked.status !== "awaiting_contact_consent") {
      throw new Error("CONTACT_CONSENT_NOT_AVAILABLE");
    }
    const participant = await getOwnParticipant(
      tx,
      connection.id,
      input.actorUserId,
    );
    const account = await tx.query.user.findFirst({
      where: eq(user.id, input.actorUserId),
    });
    if (!account?.phoneNumberVerified) {
      throw new Error("VERIFIED_PHONE_REQUIRED");
    }
    const now = new Date();
    const consentId = randomUUID();
    await tx
      .insert(contactShareConsent)
      .values({
        id: consentId,
        connectionId: connection.id,
        memberProfileId: participant.memberProfileId,
        status: "consented",
        maskedValue: maskVerifiedMobile(account.phoneNumber),
        valueFingerprint: contactFingerprint(
          account.phoneNumber,
          env.BETTER_AUTH_SECRET,
        ),
        consentTextVersion: CONTACT_CONSENT_TEXT_VERSION,
        consentedAt: now,
        withdrawnAt: null,
      })
      .onConflictDoUpdate({
        target: [
          contactShareConsent.connectionId,
          contactShareConsent.memberProfileId,
          contactShareConsent.contactMethod,
        ],
        set: {
          status: "consented",
          maskedValue: maskVerifiedMobile(account.phoneNumber),
          valueFingerprint: contactFingerprint(
            account.phoneNumber,
            env.BETTER_AUTH_SECRET,
          ),
          consentTextVersion: CONTACT_CONSENT_TEXT_VERSION,
          consentedAt: now,
          withdrawnAt: null,
          updatedAt: now,
        },
      });
    await writeAudit(tx, {
      actor: { kind: "user", userId: input.actorUserId },
      action: "contact_consent.granted",
      targetType: "consent",
      targetId: consentId,
      metadata: {
        connectionId: connection.id,
        contactMethod: "verified_mobile",
        textVersion: CONTACT_CONSENT_TEXT_VERSION,
      },
    });

    const consented = await tx
      .select({ profileId: contactShareConsent.memberProfileId })
      .from(contactShareConsent)
      .where(
        and(
          eq(contactShareConsent.connectionId, connection.id),
          eq(contactShareConsent.status, "consented"),
        ),
      );
    if (new Set(consented.map((item) => item.profileId)).size !== 2) return;

    const participants = await tx
      .select()
      .from(connectionParticipant)
      .where(eq(connectionParticipant.connectionId, connection.id))
      .orderBy(asc(connectionParticipant.side));
    if (participants.length !== 2) {
      throw new Error("CONNECTION_PARTICIPANTS_INVALID");
    }
    const deadline = new Date(
      now.getTime() + config.paymentExpiryHours * 3_600_000,
    );
    await tx.insert(paymentObligation).values(
      participants.map((item) => ({
        id: randomUUID(),
        connectionId: connection.id,
        participantProfileId: item.memberProfileId,
        userId: item.userId,
        provider: config.provider,
        state: "pending",
        currency: "KRW",
        amount: config.feeKrw,
        proposalId: input.proposalId,
        productDescription: `${getProductConfig().branding.serviceName} 소개 성사 비용`,
        paymentDeadline: deadline,
      })),
    );
    const next = afterBothContactConsents(
      locked.status as ConnectionStatus,
    );
    await tx
      .update(introductionConnection)
      .set({
        status: next,
        bothConsentedAt: now,
        paymentDeadline: deadline,
      })
      .where(eq(introductionConnection.id, connection.id));
    await notifyConnectionParticipants(tx, {
      connectionId: connection.id,
      proposalId: input.proposalId,
      type: "payment_available",
      title: "소개 연결 결제를 진행할 수 있어요",
      body: "회원님의 결제 상태만 확인할 수 있으며, 두 분의 결제가 모두 확인된 뒤 연락처가 공개됩니다.",
      event: "payment-available",
    });
    await writeAudit(tx, {
      actor: { kind: "user", userId: input.actorUserId },
      action: "connection.payment_obligations_created",
      targetType: "connection",
      targetId: connection.id,
      metadata: {
        obligationCount: 2,
        amount: config.feeKrw,
        currency: "KRW",
        deadline: deadline.toISOString(),
      },
    });
  });
}

export async function withdrawOwnContactConsent(input: {
  actorUserId: string;
  proposalId: string;
}): Promise<void> {
  const result = await db.transaction(async (tx) => {
    const connection = await tx.query.introductionConnection.findFirst({
      where: eq(introductionConnection.proposalId, input.proposalId),
    });
    if (!connection) throw new Error("CONNECTION_NOT_FOUND");
    await lockConnection(tx, connection.id);
    const locked = await tx.query.introductionConnection.findFirst({
      where: eq(introductionConnection.id, connection.id),
    });
    if (
      !locked ||
      ![
        "awaiting_contact_consent",
        "awaiting_payments",
        "partially_paid",
      ].includes(locked.status)
    ) {
      throw new Error("CONTACT_CONSENT_WITHDRAWAL_FORBIDDEN");
    }
    const participant = await getOwnParticipant(
      tx,
      connection.id,
      input.actorUserId,
    );
    const ownObligation = await tx.query.paymentObligation.findFirst({
      where: and(
        eq(paymentObligation.connectionId, connection.id),
        eq(paymentObligation.userId, input.actorUserId),
      ),
    });
    if (
      locked.status !== "awaiting_contact_consent" &&
      (!ownObligation ||
        !["pending", "failed"].includes(ownObligation.state))
    ) {
      throw new Error("CONTACT_CONSENT_WITHDRAWAL_FORBIDDEN");
    }
    const processing = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(paymentObligation)
      .where(
        and(
          eq(paymentObligation.connectionId, connection.id),
          eq(paymentObligation.state, "processing"),
        ),
      );
    if ((processing[0]?.count ?? 0) > 0) {
      throw new Error("CONTACT_CONSENT_WITHDRAWAL_PAYMENT_PROCESSING");
    }
    const changed = await tx
      .update(contactShareConsent)
      .set({ status: "withdrawn", withdrawnAt: new Date() })
      .where(
        and(
          eq(contactShareConsent.connectionId, connection.id),
          eq(
            contactShareConsent.memberProfileId,
            participant.memberProfileId,
          ),
          eq(contactShareConsent.status, "consented"),
        ),
      )
      .returning({ id: contactShareConsent.id });
    if (changed.length === 0) {
      throw new Error("CONTACT_CONSENT_NOT_ACTIVE");
    }
    await writeAudit(tx, {
      actor: { kind: "user", userId: input.actorUserId },
      action: "contact_consent.withdrawn",
      targetType: "consent",
      targetId: changed[0]!.id,
      metadata: { connectionId: connection.id },
    });
    if (locked.status === "awaiting_contact_consent") {
      return { refundId: null };
    }

    const paid = await tx
      .select()
      .from(paymentObligation)
      .where(
        and(
          eq(paymentObligation.connectionId, connection.id),
          eq(paymentObligation.state, "paid"),
        ),
      );
    if (paid.length > 1) {
      throw new Error("CONTACT_CONSENT_WITHDRAWAL_FORBIDDEN");
    }
    await tx
      .update(paymentObligation)
      .set({ state: "cancelled" })
      .where(
        and(
          eq(paymentObligation.connectionId, connection.id),
          inArray(paymentObligation.state, ["pending", "failed"]),
        ),
      );
    const refundId =
      paid.length === 1
        ? await createRefundRequestInTransaction(tx, {
            obligation: paid[0]!,
            kind: "consent_withdrawal",
            reason:
              "결제 완료 전 연락처 공유 동의 철회에 따른 소개 연결 결제 전액 자동 환불입니다.",
            actor: { kind: "system" },
          })
        : null;
    const next = afterConsentWithdrawal(
      locked.status as ConnectionStatus,
      ownObligation!.state as PaymentObligationState,
      paid.length,
    );
    if ((next === "refund_pending") !== Boolean(refundId)) {
      throw new Error("CONTACT_CONSENT_WITHDRAWAL_REFUND_MISMATCH");
    }
    await tx
      .update(introductionConnection)
      .set({
        status: next,
        ...(next === "cancelled" ? { closedAt: new Date() } : {}),
      })
      .where(eq(introductionConnection.id, connection.id));
    await notifyConnectionParticipants(tx, {
      connectionId: connection.id,
      proposalId: input.proposalId,
      type: "connection_payment_closed",
      title: "이번 연결 절차가 종료되었어요",
      body: "이번 연결 절차가 최종적으로 완료되지 않았습니다. 상대방의 구체적인 진행 상태는 공개하지 않습니다.",
      event: "consent-withdrawal",
    });
    await writeAudit(tx, {
      actor: { kind: "user", userId: input.actorUserId },
      action: "connection.cancelled_after_consent_withdrawal",
      targetType: "connection",
      targetId: connection.id,
      metadata: {
        fromStatus: locked.status,
        toStatus: next,
        paidParticipantCount: paid.length,
      },
    });
    return { refundId };
  });
  if (result.refundId) {
    await processRefundRequest({ refundRequestId: result.refundId });
  }
}

function tossCustomerKey(userId: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`toss-customer:${userId}`)
    .digest("hex")
    .slice(0, 40);
}

export type PaymentInitiation = {
  attemptId: string;
  provider: "fake" | "toss";
  orderId: string;
  orderName: string;
  amount: number;
  currency: "KRW";
  successUrl: string;
  failUrl: string;
  customerKey: string;
  tossClientKey: string | null;
};

export async function initiateOwnPayment(input: {
  actorUserId: string;
  proposalId: string;
}): Promise<PaymentInitiation> {
  const config = getConnectionConfig();
  const env = getServerEnv();
  return db.transaction(async (tx) => {
    const [connection] = await tx
      .select()
      .from(introductionConnection)
      .where(eq(introductionConnection.proposalId, input.proposalId))
      .limit(1);
    if (!connection) throw new Error("CONNECTION_NOT_FOUND");
    await lockConnection(tx, connection.id);
    const participant = await getOwnParticipant(
      tx,
      connection.id,
      input.actorUserId,
    );
    const [obligation] = await tx
      .select()
      .from(paymentObligation)
      .where(
        and(
          eq(paymentObligation.connectionId, connection.id),
          eq(paymentObligation.userId, input.actorUserId),
          eq(
            paymentObligation.participantProfileId,
            participant.memberProfileId,
          ),
        ),
      )
      .limit(1);
    if (!obligation) throw new Error("PAYMENT_OBLIGATION_NOT_FOUND");
    await tx.execute(
      sql`select id from payment_obligation where id = ${obligation.id} for update`,
    );
    const lockedConnection =
      await tx.query.introductionConnection.findFirst({
        where: eq(introductionConnection.id, connection.id),
      });
    const lockedObligation = await tx.query.paymentObligation.findFirst({
      where: eq(paymentObligation.id, obligation.id),
    });
    if (!lockedConnection || !lockedObligation) {
      throw new Error("PAYMENT_OBLIGATION_NOT_FOUND");
    }
    if (
      !["awaiting_payments", "partially_paid"].includes(
        lockedConnection.status,
      ) ||
      new Date() >= lockedObligation.paymentDeadline
    ) {
      throw new Error("PAYMENT_NOT_AVAILABLE");
    }
    if (
      ["paid", "refund_pending", "refunded", "cancelled"].includes(
        lockedObligation.state,
      )
    ) {
      throw new Error("PAYMENT_ALREADY_COMPLETED");
    }
    const consentCount = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(contactShareConsent)
      .where(
        and(
          eq(contactShareConsent.connectionId, connection.id),
          eq(contactShareConsent.status, "consented"),
        ),
      );
    if (consentCount[0]?.count !== 2) {
      throw new Error("BOTH_CONTACT_CONSENTS_REQUIRED");
    }
    await rateLimitPaymentAction(
      tx,
      `payment-init:${input.actorUserId}:${connection.id}`,
    );

    let paymentStartState =
      lockedObligation.state as PaymentObligationState;
    if (lockedObligation.state === "processing") {
      const latest = await tx.query.paymentAttempt.findFirst({
        where: eq(paymentAttempt.obligationId, lockedObligation.id),
        orderBy: desc(paymentAttempt.initiatedAt),
      });
      if (
        latest &&
        Date.now() - latest.initiatedAt.getTime() < 30 * 60 * 1000
      ) {
        throw new Error("PAYMENT_ALREADY_PROCESSING");
      }
      if (latest && ["created", "requested", "confirming"].includes(latest.state)) {
        await tx
          .update(paymentAttempt)
          .set({ state: "expired", failureCode: "ATTEMPT_TIMEOUT" })
          .where(eq(paymentAttempt.id, latest.id));
      }
      paymentStartState = "failed";
    }

    const attemptId = randomUUID();
    const orderId = `intro_${randomUUID().replaceAll("-", "")}`;
    const confirmationIdempotencyKey = `confirm_${randomUUID()}`;
    await tx.insert(paymentAttempt).values({
      id: attemptId,
      obligationId: lockedObligation.id,
      provider: lockedObligation.provider,
      orderId,
      state: "requested",
      expectedCurrency: "KRW",
      expectedAmount: lockedObligation.amount,
      confirmationIdempotencyKey,
    });
    await tx
      .update(paymentObligation)
      .set({
        state: beginPaymentProcessing(paymentStartState),
        lastFailureCode: null,
      })
      .where(eq(paymentObligation.id, lockedObligation.id));
    await writeAudit(tx, {
      actor: { kind: "user", userId: input.actorUserId },
      action: "payment.attempt_created",
      targetType: "payment",
      targetId: lockedObligation.id,
      metadata: {
        attemptId,
        provider: lockedObligation.provider,
        orderId,
        amount: lockedObligation.amount,
        currency: "KRW",
      },
    });

    const successUrl = `${config.publicBaseUrl}/introductions/${input.proposalId}/payment/success`;
    const failUrl = `${config.publicBaseUrl}/introductions/${input.proposalId}/payment/fail`;
    return {
      attemptId,
      provider: lockedObligation.provider as "fake" | "toss",
      orderId,
      orderName: lockedObligation.productDescription,
      amount: lockedObligation.amount,
      currency: "KRW",
      successUrl,
      failUrl,
      customerKey: tossCustomerKey(
        input.actorUserId,
        env.BETTER_AUTH_SECRET,
      ),
      tossClientKey:
        lockedObligation.provider === "toss"
          ? (config.tossClientKey ?? null)
          : null,
    };
  });
}

type FinalizePaymentResult = {
  connectionStatus: ConnectionStatus;
  alreadyProcessed: boolean;
  refundRequestId?: string;
};

async function finalizeVerifiedPayment(
  input: {
    actor: Actor;
    attemptId: string;
    verified: VerifiedProviderPayment;
  },
): Promise<FinalizePaymentResult> {
  return db.transaction(async (tx) => {
    const attempt = await tx.query.paymentAttempt.findFirst({
      where: eq(paymentAttempt.id, input.attemptId),
    });
    if (!attempt) throw new Error("PAYMENT_ATTEMPT_NOT_FOUND");
    const obligation = await tx.query.paymentObligation.findFirst({
      where: eq(paymentObligation.id, attempt.obligationId),
    });
    if (!obligation) throw new Error("PAYMENT_OBLIGATION_NOT_FOUND");
    await lockConnection(tx, obligation.connectionId);
    await tx.execute(
      sql`select id from payment_obligation where id = ${obligation.id} for update`,
    );
    await tx.execute(
      sql`select id from payment_attempt where id = ${attempt.id} for update`,
    );
    const [lockedConnection, lockedObligation, lockedAttempt] =
      await Promise.all([
        tx.query.introductionConnection.findFirst({
          where: eq(introductionConnection.id, obligation.connectionId),
        }),
        tx.query.paymentObligation.findFirst({
          where: eq(paymentObligation.id, obligation.id),
        }),
        tx.query.paymentAttempt.findFirst({
          where: eq(paymentAttempt.id, attempt.id),
        }),
      ]);
    if (!lockedConnection || !lockedObligation || !lockedAttempt) {
      throw new Error("PAYMENT_FINALIZATION_RECORD_MISSING");
    }
    if (
      lockedAttempt.state === "succeeded" &&
      ["paid", "refund_pending", "refunded"].includes(
        lockedObligation.state,
      )
    ) {
      return {
        connectionStatus: lockedConnection.status as ConnectionStatus,
        alreadyProcessed: true,
      };
    }
    if (
      input.verified.orderId !== lockedAttempt.orderId ||
      input.verified.totalAmount !== lockedAttempt.expectedAmount ||
      input.verified.currency !== lockedAttempt.expectedCurrency ||
      input.verified.status !== "DONE"
    ) {
      throw new Error("PAYMENT_PROVIDER_RESULT_MISMATCH");
    }
    const reused = await tx
      .select({ id: paymentAttempt.id })
      .from(paymentAttempt)
      .where(
        and(
          eq(paymentAttempt.providerPaymentKey, input.verified.paymentKey),
          ne(paymentAttempt.id, lockedAttempt.id),
        ),
      )
      .limit(1);
    if (reused.length > 0) throw new Error("PAYMENT_KEY_REUSED");

    const now = new Date();
    const invalidConnectionState = [
      "payment_expired",
      "cancellation_pending",
      "refund_pending",
      "refunded",
      "cancelled",
    ].includes(lockedConnection.status);
    const late =
      lockedConnection.paymentDeadline !== null &&
      now >= lockedConnection.paymentDeadline;
    await tx
      .update(paymentAttempt)
      .set({
        state: "succeeded",
        providerPaymentKey: input.verified.paymentKey,
        providerStatus: input.verified.status,
        confirmedAt: now,
        failureCode: null,
      })
      .where(eq(paymentAttempt.id, lockedAttempt.id));
    await tx
      .update(paymentObligation)
      .set({
        state:
          invalidConnectionState || late
            ? "paid"
            : completeVerifiedPayment(
                lockedObligation.state as PaymentObligationState,
              ),
        providerPaymentKey: input.verified.paymentKey,
        providerStatus: input.verified.status,
        paidAt: now,
        lastFailureCode: null,
      })
      .where(eq(paymentObligation.id, lockedObligation.id));

    if (invalidConnectionState || late) {
      const refundId = await createRefundRequestInTransaction(tx, {
        obligation: {
          ...lockedObligation,
          state: "paid",
          providerPaymentKey: input.verified.paymentKey,
        },
        kind: "late_payment",
        reason: "유효하지 않거나 만료된 연결 상태 이후 승인된 결제의 자동 환불입니다.",
        actor: { kind: "system" },
      });
      await tx
        .update(introductionConnection)
        .set({ status: "refund_pending" })
        .where(eq(introductionConnection.id, lockedConnection.id));
      await writeAudit(tx, {
        actor: input.actor,
        action: "payment.verified_late_refund_required",
        targetType: "payment",
        targetId: lockedObligation.id,
        metadata: {
          attemptId: lockedAttempt.id,
          connectionId: lockedConnection.id,
        },
      });
      return {
        connectionStatus: "refund_pending",
        alreadyProcessed: false,
        refundRequestId: refundId,
      };
    }

    const paid = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(paymentObligation)
      .where(
        and(
          eq(paymentObligation.connectionId, lockedConnection.id),
          eq(paymentObligation.state, "paid"),
        ),
      );
    const paidCount = paid[0]?.count ?? 0;
    const next = afterVerifiedPayment(
      lockedConnection.status as ConnectionStatus,
      paidCount,
    );
    await tx
      .update(introductionConnection)
      .set({
        status: next,
        ...(next === "fully_paid"
          ? { fullyPaidAt: now, contactReleasedAt: now }
          : {}),
      })
      .where(eq(introductionConnection.id, lockedConnection.id));
    await createConnectionNotification(tx, {
      userId: lockedObligation.userId,
      proposalId: lockedObligation.proposalId,
      type: "payment_confirmed",
      title: "회원님의 결제가 확인되었어요",
      body: "연결 절차가 아직 완료되지 않았습니다. 두 분의 결제가 모두 확인되면 연락처가 공개됩니다.",
      dedupeKey: `connection:${lockedConnection.id}:own-payment-confirmed:${lockedObligation.userId}`,
    });
    if (next === "fully_paid") {
      await scheduleFeedbackRequestsInTransaction(tx, {
        connectionId: lockedConnection.id,
        proposalId: lockedObligation.proposalId,
        releasedAt: now,
      });
      await notifyConnectionParticipants(tx, {
        connectionId: lockedConnection.id,
        proposalId: lockedObligation.proposalId,
        type: "connection_completed",
        title: "두 분의 연결 준비가 완료되었어요",
        body: "두 분의 결제가 모두 확인되어 상대방의 동의된 연락처를 확인할 수 있습니다.",
        event: "connection-completed",
      });
    }
    await writeAudit(tx, {
      actor: input.actor,
      action: "payment.verified",
      targetType: "payment",
      targetId: lockedObligation.id,
      metadata: {
        attemptId: lockedAttempt.id,
        connectionId: lockedConnection.id,
        fromConnectionStatus: lockedConnection.status,
        toConnectionStatus: next,
        paidParticipantCount: paidCount,
        provider: lockedObligation.provider,
      },
    });
    return { connectionStatus: next, alreadyProcessed: false };
  });
}

export async function confirmOwnPayment(input: {
  actorUserId: string;
  proposalId: string;
  orderId: string;
  paymentKey: string;
  amount: number;
  fakeScenario?: FakePaymentScenario;
}): Promise<FinalizePaymentResult> {
  const prepared = await db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        attempt: paymentAttempt,
        obligation: paymentObligation,
        connection: introductionConnection,
      })
      .from(paymentAttempt)
      .innerJoin(
        paymentObligation,
        eq(paymentObligation.id, paymentAttempt.obligationId),
      )
      .innerJoin(
        introductionConnection,
        eq(introductionConnection.id, paymentObligation.connectionId),
      )
      .where(
        and(
          eq(paymentAttempt.orderId, input.orderId),
          eq(paymentObligation.userId, input.actorUserId),
          eq(paymentObligation.proposalId, input.proposalId),
        ),
      )
      .limit(1);
    if (!row) throw new Error("PAYMENT_ATTEMPT_NOT_FOUND");
    await lockConnection(tx, row.connection.id);
    await tx.execute(
      sql`select id from payment_attempt where id = ${row.attempt.id} for update`,
    );
    const lockedAttempt = await tx.query.paymentAttempt.findFirst({
      where: eq(paymentAttempt.id, row.attempt.id),
    });
    if (!lockedAttempt) throw new Error("PAYMENT_ATTEMPT_NOT_FOUND");
    if (
      input.amount !== lockedAttempt.expectedAmount ||
      input.paymentKey.length === 0
    ) {
      throw new Error("PAYMENT_CALLBACK_MISMATCH");
    }
    if (lockedAttempt.state === "succeeded") {
      return { ...row, attempt: lockedAttempt, alreadySucceeded: true };
    }
    if (
      !["requested", "confirming", "failed"].includes(lockedAttempt.state)
    ) {
      throw new Error("PAYMENT_CONFIRMATION_INVALID");
    }
    if (
      !["awaiting_payments", "partially_paid"].includes(
        row.connection.status,
      ) ||
      new Date() >= row.obligation.paymentDeadline
    ) {
      await tx
        .update(paymentAttempt)
        .set({ state: "expired", failureCode: "PAYMENT_DEADLINE_EXPIRED" })
        .where(eq(paymentAttempt.id, lockedAttempt.id));
      throw new Error("PAYMENT_DEADLINE_EXPIRED");
    }
    await tx
      .update(paymentAttempt)
      .set({ state: "confirming", providerPaymentKey: input.paymentKey })
      .where(eq(paymentAttempt.id, lockedAttempt.id));
    return { ...row, attempt: lockedAttempt, alreadySucceeded: false };
  });

  if (prepared.alreadySucceeded) {
    return finalizeVerifiedPayment({
      actor: { kind: "user", userId: input.actorUserId },
      attemptId: prepared.attempt.id,
      verified: {
        provider: prepared.obligation.provider as "fake" | "toss",
        paymentKey:
          prepared.attempt.providerPaymentKey ?? input.paymentKey,
        orderId: prepared.attempt.orderId,
        status: "DONE",
        totalAmount: prepared.attempt.expectedAmount,
        currency: "KRW",
        method: null,
        approvedAt: prepared.attempt.confirmedAt?.toISOString() ?? null,
      },
    });
  }

  const provider = getPaymentProvider();
  if (provider.kind !== prepared.obligation.provider) {
    throw new Error("PAYMENT_PROVIDER_CONFIGURATION_CHANGED");
  }
  let verified: VerifiedProviderPayment;
  try {
    verified = await provider.confirm({
      paymentKey: input.paymentKey,
      orderId: prepared.attempt.orderId,
      amount: prepared.attempt.expectedAmount,
      currency: "KRW",
      idempotencyKey: prepared.attempt.confirmationIdempotencyKey,
      ...(input.fakeScenario ? { fakeScenario: input.fakeScenario } : {}),
    });
  } catch (error) {
    const code =
      error instanceof PaymentProviderError
        ? error.code
        : "PAYMENT_PROVIDER_ERROR";
    await db.transaction(async (tx) => {
      const attempt = await tx.query.paymentAttempt.findFirst({
        where: eq(paymentAttempt.id, prepared.attempt.id),
      });
      if (attempt?.state === "succeeded") return;
      await tx
        .update(paymentAttempt)
        .set({ state: "failed", failureCode: code })
        .where(eq(paymentAttempt.id, prepared.attempt.id));
      const obligation = await tx.query.paymentObligation.findFirst({
        where: eq(paymentObligation.id, prepared.obligation.id),
      });
      if (obligation?.state === "processing") {
        await tx
          .update(paymentObligation)
          .set({
            state: failPayment(
              obligation.state as PaymentObligationState,
            ),
            lastFailureCode: code,
          })
          .where(eq(paymentObligation.id, obligation.id));
      }
      await writeAudit(tx, {
        actor: { kind: "user", userId: input.actorUserId },
        action: "payment.confirmation_failed",
        targetType: "payment",
        targetId: prepared.obligation.id,
        metadata: { attemptId: prepared.attempt.id, code },
      });
    });
    throw new Error(code);
  }
  const result = await finalizeVerifiedPayment({
    actor: { kind: "user", userId: input.actorUserId },
    attemptId: prepared.attempt.id,
    verified,
  });
  if (result.refundRequestId) {
    await processRefundRequest({
      refundRequestId: result.refundRequestId,
    });
  }
  return result;
}

export async function completeOwnFakePayment(input: {
  actorUserId: string;
  proposalId: string;
  attemptId: string;
  scenario: FakePaymentScenario;
}): Promise<
  FinalizePaymentResult | { outcome: "failed" | "cancelled" | "delayed" }
> {
  const config = getConnectionConfig();
  if (config.provider !== "fake") throw new Error("FAKE_PAYMENT_UNAVAILABLE");
  const [row] = await db
    .select({
      attempt: paymentAttempt,
      obligation: paymentObligation,
    })
    .from(paymentAttempt)
    .innerJoin(
      paymentObligation,
      eq(paymentObligation.id, paymentAttempt.obligationId),
    )
    .where(
      and(
        eq(paymentAttempt.id, input.attemptId),
        eq(paymentObligation.userId, input.actorUserId),
        eq(paymentObligation.proposalId, input.proposalId),
      ),
    )
    .limit(1);
  if (!row) throw new Error("PAYMENT_ATTEMPT_NOT_FOUND");
  if (
    input.scenario === "delayed_success" &&
    row.attempt.state === "requested"
  ) {
    await db.transaction(async (tx) => {
      const changed = await tx
        .update(paymentAttempt)
        .set({
          state: "confirming",
          providerPaymentKey: buildFakePaymentKey(
            "delayed_success",
            row.attempt.orderId,
          ),
        })
        .where(
          and(
            eq(paymentAttempt.id, row.attempt.id),
            eq(paymentAttempt.state, "requested"),
          ),
        )
        .returning({ id: paymentAttempt.id });
      if (changed.length === 0) return;
      await writeAudit(tx, {
        actor: { kind: "user", userId: input.actorUserId },
        action: "payment.delayed_confirmation_pending",
        targetType: "payment",
        targetId: row.obligation.id,
        metadata: { attemptId: row.attempt.id },
      });
    });
    return { outcome: "delayed" };
  }
  let fakeEventId: string | null = null;
  if (input.scenario === "duplicate_webhook") {
    fakeEventId = randomUUID();
    const inserted = await db
      .insert(paymentEvent)
      .values({
        id: fakeEventId,
        provider: "fake",
        providerEventId: `fake-status:${row.attempt.orderId}`,
        eventType: "PAYMENT_STATUS_CHANGED",
        orderId: row.attempt.orderId,
        status: "received",
        summary: { scenario: "duplicate_webhook" },
        occurredAt: new Date(),
      })
      .onConflictDoNothing({
        target: [paymentEvent.provider, paymentEvent.providerEventId],
      })
      .returning({ id: paymentEvent.id });
    if (inserted.length === 0) fakeEventId = null;
  }
  try {
    const result = await confirmOwnPayment({
      actorUserId: input.actorUserId,
      proposalId: input.proposalId,
      orderId: row.attempt.orderId,
      paymentKey: buildFakePaymentKey(input.scenario, row.attempt.orderId),
      amount: row.attempt.expectedAmount,
      fakeScenario: input.scenario,
    });
    if (fakeEventId) {
      await db.transaction(async (tx) => {
        await tx
          .update(paymentEvent)
          .set({ status: "processed", processedAt: new Date() })
          .where(eq(paymentEvent.id, fakeEventId!));
        await writeAudit(tx, {
          actor: { kind: "system" },
          action: "payment_event.processed",
          targetType: "payment_event",
          targetId: fakeEventId!,
          metadata: {
            eventType: "PAYMENT_STATUS_CHANGED",
            provider: "fake",
          },
        });
      });
    }
    return result;
  } catch (error) {
    if (fakeEventId) {
      await db
        .update(paymentEvent)
        .set({
          status: "failed",
          failureCode: "FAKE_EVENT_PROCESSING_FAILED",
          retryCount: sql`${paymentEvent.retryCount} + 1`,
        })
        .where(eq(paymentEvent.id, fakeEventId));
    }
    if (input.scenario === "cancellation") return { outcome: "cancelled" };
    if (input.scenario === "failure") return { outcome: "failed" };
    throw error;
  }
}

export async function markOwnPaymentFailure(input: {
  actorUserId: string;
  proposalId: string;
  orderId: string;
  code: string;
}): Promise<void> {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        attemptId: paymentAttempt.id,
        attemptState: paymentAttempt.state,
        obligationId: paymentObligation.id,
        obligationState: paymentObligation.state,
      })
      .from(paymentAttempt)
      .innerJoin(
        paymentObligation,
        eq(paymentObligation.id, paymentAttempt.obligationId),
      )
      .where(
        and(
          eq(paymentAttempt.orderId, input.orderId),
          eq(paymentObligation.userId, input.actorUserId),
          eq(paymentObligation.proposalId, input.proposalId),
        ),
      )
      .limit(1);
    if (!row || row.attemptState === "succeeded") return;
    const safeCode = input.code.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80);
    await tx
      .update(paymentAttempt)
      .set({ state: "failed", failureCode: safeCode || "PAYMENT_FAILED" })
      .where(eq(paymentAttempt.id, row.attemptId));
    if (row.obligationState === "processing") {
      await tx
        .update(paymentObligation)
        .set({ state: "failed", lastFailureCode: safeCode || "PAYMENT_FAILED" })
        .where(eq(paymentObligation.id, row.obligationId));
    }
  });
}

async function createRefundRequestInTransaction(
  tx: DatabaseTransaction,
  input: {
    obligation: typeof paymentObligation.$inferSelect;
    kind: RefundKind;
    reason: string;
    actor: Actor | { kind: "admin"; userId: string };
  },
): Promise<string> {
  if (!input.obligation.providerPaymentKey) {
    throw new Error("REFUND_PAYMENT_KEY_REQUIRED");
  }
  const existing = await tx.query.refundRequest.findFirst({
    where: eq(refundRequest.obligationId, input.obligation.id),
  });
  if (existing) return existing.id;
  const id = randomUUID();
  const idempotencyKey = `refund_${randomUUID()}`;
  await tx.insert(refundRequest).values({
    id,
    obligationId: input.obligation.id,
    provider: input.obligation.provider,
    idempotencyKey,
    kind: input.kind,
    status: "requested",
    reason: input.reason.trim(),
    amount: input.obligation.amount,
    currency: "KRW",
    requestedByUserId:
      input.actor.kind === "admin" ? input.actor.userId : null,
    actorKind: input.actor.kind === "admin" ? "admin" : "system",
  });
  await tx
    .update(paymentObligation)
    .set({
      state: beginRefund(
        input.obligation.state as PaymentObligationState,
      ),
    })
    .where(eq(paymentObligation.id, input.obligation.id));
  await createConnectionNotification(tx, {
    userId: input.obligation.userId,
    proposalId: input.obligation.proposalId,
    type: "refund_initiated",
    title: "환불 절차가 시작되었어요",
    body: "결제 금액 전액의 환불 처리를 시작했습니다.",
    dedupeKey: `refund:${id}:initiated:${input.obligation.userId}`,
  });
  await writeAudit(tx, {
    actor:
      input.actor.kind === "admin"
        ? { kind: "user", userId: input.actor.userId }
        : { kind: "system" },
    action: "refund.requested",
    targetType: "refund",
    targetId: id,
    metadata: {
      obligationId: input.obligation.id,
      kind: input.kind,
      amount: input.obligation.amount,
      currency: "KRW",
    },
  });
  return id;
}

export async function processRefundRequest(input: {
  refundRequestId: string;
  fakeScenario?: FakeRefundScenario;
}): Promise<"completed" | "failed" | "already_completed"> {
  const prepared = await db.transaction(async (tx) => {
    const request = await tx.query.refundRequest.findFirst({
      where: eq(refundRequest.id, input.refundRequestId),
    });
    if (!request) throw new Error("REFUND_REQUEST_NOT_FOUND");
    await tx.execute(
      sql`select id from refund_request where id = ${request.id} for update`,
    );
    const locked = await tx.query.refundRequest.findFirst({
      where: eq(refundRequest.id, request.id),
    });
    if (!locked) throw new Error("REFUND_REQUEST_NOT_FOUND");
    if (locked.status === "completed") {
      return { request: locked, alreadyCompleted: true, attempt: null };
    }
    if (!["requested", "failed"].includes(locked.status)) {
      throw new Error("REFUND_ALREADY_PROCESSING");
    }
    const obligation = await tx.query.paymentObligation.findFirst({
      where: eq(paymentObligation.id, locked.obligationId),
    });
    if (!obligation?.providerPaymentKey) {
      throw new Error("REFUND_PAYMENT_NOT_FOUND");
    }
    const attempt = await tx.query.paymentAttempt.findFirst({
      where: and(
        eq(paymentAttempt.obligationId, obligation.id),
        eq(paymentAttempt.state, "succeeded"),
      ),
      orderBy: desc(paymentAttempt.confirmedAt),
    });
    if (!attempt) throw new Error("REFUND_PAYMENT_ATTEMPT_NOT_FOUND");
    await tx
      .update(refundRequest)
      .set({
        status: "processing",
        processingAt: new Date(),
        failureCode: null,
      })
      .where(eq(refundRequest.id, locked.id));
    return {
      request: locked,
      obligation,
      attempt,
      alreadyCompleted: false,
    };
  });
  if (prepared.alreadyCompleted) return "already_completed";
  if (!prepared.attempt || !("obligation" in prepared)) {
    throw new Error("REFUND_PAYMENT_ATTEMPT_NOT_FOUND");
  }
  const provider = getPaymentProvider();
  if (provider.kind !== prepared.request.provider) {
    throw new Error("PAYMENT_PROVIDER_CONFIGURATION_CHANGED");
  }
  try {
    const refunded = await provider.refund({
      paymentKey: prepared.obligation.providerPaymentKey!,
      orderId: prepared.attempt.orderId,
      amount: prepared.request.amount,
      currency: "KRW",
      reason: prepared.request.reason,
      idempotencyKey: prepared.request.idempotencyKey,
      ...(input.fakeScenario ? { fakeScenario: input.fakeScenario } : {}),
    });
    await db.transaction(async (tx) => {
      await lockConnection(tx, prepared.obligation.connectionId);
      const now = new Date(refunded.cancelledAt);
      await tx
        .update(refundRequest)
        .set({
          status: "completed",
          completedAt: now,
          providerTransactionKey: refunded.transactionKey,
          failureCode: null,
        })
        .where(eq(refundRequest.id, prepared.request.id));
      await tx
        .update(paymentObligation)
        .set({
          state: completeRefund("refund_pending"),
          refundedAt: now,
          providerStatus: refunded.status,
        })
        .where(eq(paymentObligation.id, prepared.obligation.id));
      const remaining = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(paymentObligation)
        .where(
          and(
            eq(
              paymentObligation.connectionId,
              prepared.obligation.connectionId,
            ),
            inArray(paymentObligation.state, ["paid", "refund_pending"]),
          ),
        );
      if ((remaining[0]?.count ?? 0) === 0) {
        const connection = await tx.query.introductionConnection.findFirst({
          where: eq(
            introductionConnection.id,
            prepared.obligation.connectionId,
          ),
        });
        if (connection?.status === "refund_pending") {
          await tx
            .update(introductionConnection)
            .set({
              status: afterAllRefundsCompleted(
                connection.status as ConnectionStatus,
              ),
              closedAt: now,
            })
            .where(eq(introductionConnection.id, connection.id));
        }
      }
      await createConnectionNotification(tx, {
        userId: prepared.obligation.userId,
        proposalId: prepared.obligation.proposalId,
        type: "refund_completed",
        title: "환불이 완료되었어요",
        body: "결제 금액 전액의 환불이 완료되었습니다.",
        dedupeKey: `refund:${prepared.request.id}:completed:${prepared.obligation.userId}`,
      });
      await writeAudit(tx, {
        actor: { kind: "system" },
        action: "refund.completed",
        targetType: "refund",
        targetId: prepared.request.id,
        metadata: {
          obligationId: prepared.obligation.id,
          provider: prepared.obligation.provider,
        },
      });
    });
    return "completed";
  } catch (error) {
    const code =
      error instanceof PaymentProviderError
        ? error.code
        : "REFUND_PROVIDER_ERROR";
    await db.transaction(async (tx) => {
      await tx
        .update(refundRequest)
        .set({ status: "failed", failedAt: new Date(), failureCode: code })
        .where(eq(refundRequest.id, prepared.request.id));
      await createConnectionNotification(tx, {
        userId: prepared.obligation.userId,
        proposalId: prepared.obligation.proposalId,
        type: "refund_support_required",
        title: "환불 확인에 시간이 더 필요해요",
        body: "지원팀이 환불 상태를 확인하고 있습니다. 결제 정보는 안전하게 보존됩니다.",
        dedupeKey: `refund:${prepared.request.id}:failed:${prepared.obligation.userId}`,
      });
      await writeAudit(tx, {
        actor: { kind: "system" },
        action: "refund.failed",
        targetType: "refund",
        targetId: prepared.request.id,
        metadata: { code },
      });
    });
    return "failed";
  }
}

export async function expireDueConnections(
  now = new Date(),
): Promise<{ expired: number; refundRequested: number; refundFailed: number }> {
  const due = await db
    .select({ id: introductionConnection.id })
    .from(introductionConnection)
    .where(
      and(
        inArray(introductionConnection.status, [
          "awaiting_payments",
          "partially_paid",
        ]),
        lt(introductionConnection.paymentDeadline, now),
      ),
    );
  let expired = 0;
  let refundRequested = 0;
  let refundFailed = 0;
  const refunds: string[] = [];
  for (const item of due) {
    const result = await db.transaction(async (tx) => {
      await lockConnection(tx, item.id);
      const connection = await tx.query.introductionConnection.findFirst({
        where: eq(introductionConnection.id, item.id),
      });
      if (
        !connection ||
        !["awaiting_payments", "partially_paid"].includes(connection.status) ||
        !connection.paymentDeadline ||
        connection.paymentDeadline >= now
      ) {
        return null;
      }
      const obligations = await tx
        .select()
        .from(paymentObligation)
        .where(eq(paymentObligation.connectionId, connection.id));
      const paid = obligations.filter((obligation) => obligation.state === "paid");
      const next = afterPaymentDeadline(
        connection.status as ConnectionStatus,
        paid.length,
      );
      await tx
        .update(introductionConnection)
        .set({
          status: next,
          closedAt: paid.length === 0 ? now : null,
        })
        .where(eq(introductionConnection.id, connection.id));
      await tx
        .update(paymentObligation)
        .set({ state: "cancelled" })
        .where(
          and(
            eq(paymentObligation.connectionId, connection.id),
            inArray(paymentObligation.state, [
              "pending",
              "processing",
              "failed",
            ]),
          ),
        );
      let refundId: string | null = null;
      if (paid.length === 1) {
        refundId = await createRefundRequestInTransaction(tx, {
          obligation: paid[0]!,
          kind: "automatic_expiry",
          reason: "상대방 결제 기한 만료에 따른 소개 연결 결제 전액 자동 환불입니다.",
          actor: { kind: "system" },
        });
      }
      await notifyConnectionParticipants(tx, {
        connectionId: connection.id,
        proposalId: connection.proposalId,
        type: "connection_payment_closed",
        title: "이번 연결 절차가 종료되었어요",
        body: "결제 기한 안에 연결 절차가 완료되지 않았습니다. 상대방의 구체적인 진행 상태는 공개하지 않습니다.",
        event: "payment-expired",
      });
      await writeAudit(tx, {
        actor: { kind: "system" },
        action: "connection.payment_expired",
        targetType: "connection",
        targetId: connection.id,
        metadata: {
          fromStatus: connection.status,
          toStatus: next,
          paidParticipantCount: paid.length,
        },
      });
      return { refundId };
    });
    if (!result) continue;
    expired += 1;
    if (result.refundId) {
      refundRequested += 1;
      refunds.push(result.refundId);
    }
  }
  for (const refundRequestId of refunds) {
    const outcome = await processRefundRequest({ refundRequestId });
    if (outcome === "failed") refundFailed += 1;
  }
  return { expired, refundRequested, refundFailed };
}

export async function getOwnContact(input: {
  actorUserId: string;
  proposalId: string;
  requestMetadata: Record<string, unknown>;
}) {
  const env = getServerEnv();
  return db.transaction(async (tx) => {
    const connection = await tx.query.introductionConnection.findFirst({
      where: eq(introductionConnection.proposalId, input.proposalId),
    });
    if (!connection) throw new Error("CONNECTION_NOT_FOUND");
    await lockConnection(tx, connection.id);
    const locked = await tx.query.introductionConnection.findFirst({
      where: eq(introductionConnection.id, connection.id),
    });
    if (
      !locked ||
      !["fully_paid", "contact_revealed"].includes(locked.status) ||
      !locked.contactReleasedAt
    ) {
      throw new Error("CONTACT_NOT_AVAILABLE");
    }
    const participant = await getOwnParticipant(
      tx,
      connection.id,
      input.actorUserId,
    );
    const participants = await tx
      .select({
        profileId: connectionParticipant.memberProfileId,
        userId: connectionParticipant.userId,
        name: user.name,
        phoneNumber: user.phoneNumber,
        phoneVerified: user.phoneNumberVerified,
      })
      .from(connectionParticipant)
      .innerJoin(user, eq(user.id, connectionParticipant.userId))
      .where(eq(connectionParticipant.connectionId, connection.id));
    const other = participants.find(
      (item) => item.profileId !== participant.memberProfileId,
    );
    if (!other?.phoneVerified) throw new Error("CONTACT_NOT_AVAILABLE");
    const [paidCount, consentRows] = await Promise.all([
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(paymentObligation)
        .where(
          and(
            eq(paymentObligation.connectionId, connection.id),
            eq(paymentObligation.state, "paid"),
          ),
        ),
      tx
        .select()
        .from(contactShareConsent)
        .where(
          and(
            eq(contactShareConsent.connectionId, connection.id),
            eq(contactShareConsent.status, "consented"),
          ),
        ),
    ]);
    if (paidCount[0]?.count !== 2 || consentRows.length !== 2) {
      throw new Error("CONTACT_NOT_AVAILABLE");
    }
    const otherConsent = consentRows.find(
      (consent) => consent.memberProfileId === other.profileId,
    );
    if (
      !otherConsent ||
      otherConsent.valueFingerprint !==
        contactFingerprint(other.phoneNumber, env.BETTER_AUTH_SECRET)
    ) {
      throw new Error("CONTACT_CONSENT_VALUE_CHANGED");
    }
    const prior = await tx
      .select({ id: contactAccessLedger.id })
      .from(contactAccessLedger)
      .where(
        and(
          eq(contactAccessLedger.connectionId, connection.id),
          eq(contactAccessLedger.viewerUserId, input.actorUserId),
        ),
      )
      .limit(1);
    const accessKind =
      prior.length === 0 ? ("first_reveal" as const) : ("repeat_access" as const);
    const ledgerId = randomUUID();
    await tx.insert(contactAccessLedger).values({
      id: ledgerId,
      proposalId: input.proposalId,
      connectionId: connection.id,
      viewerUserId: input.actorUserId,
      otherParticipantProfileId: other.profileId,
      accessKind,
      requestMetadata: input.requestMetadata,
    });
    if (locked.status === "fully_paid") {
      await tx
        .update(introductionConnection)
        .set({
          status: afterContactAccess(locked.status as ConnectionStatus),
        })
        .where(eq(introductionConnection.id, connection.id));
    }
    await writeAudit(tx, {
      actor: { kind: "user", userId: input.actorUserId },
      action: "contact.accessed",
      targetType: "contact_access",
      targetId: ledgerId,
      metadata: {
        connectionId: connection.id,
        accessKind,
        contactMethod: "verified_mobile",
      },
    });
    return {
      displayName: other.name,
      phoneNumber: other.phoneNumber,
      accessKind,
    };
  });
}

export async function listConnectionsForStaff(actorRole: AppRole) {
  if (!isStaffRole(actorRole)) throw new Error("ADMIN_FORBIDDEN");
  return db
    .select({
      id: introductionConnection.id,
      proposalId: introductionConnection.proposalId,
      status: introductionConnection.status,
      paymentDeadline: introductionConnection.paymentDeadline,
      contactReleasedAt: introductionConnection.contactReleasedAt,
      createdAt: introductionConnection.createdAt,
    })
    .from(introductionConnection)
    .orderBy(desc(introductionConnection.createdAt))
    .limit(200);
}

export async function getConnectionForStaff(input: {
  actorUserId: string;
  actorRole: AppRole;
  connectionId: string;
}) {
  if (!isStaffRole(input.actorRole)) throw new Error("ADMIN_FORBIDDEN");
  const connection = await db.query.introductionConnection.findFirst({
    where: eq(introductionConnection.id, input.connectionId),
    with: { participants: true, obligations: { with: { attempts: true, refunds: true } } },
  });
  if (!connection) return null;
  const [events, audits, accessCount] = await Promise.all([
    db
      .select()
      .from(paymentEvent)
      .where(
        or(
          inArray(
            paymentEvent.orderId,
            connection.obligations
              .flatMap((obligation) => obligation.attempts)
              .map((attempt) => attempt.orderId),
          ),
          eq(paymentEvent.orderId, "__no_order__"),
        ),
      )
      .orderBy(desc(paymentEvent.createdAt)),
    db
      .select()
      .from(auditEvent)
      .where(
        or(
          and(
            eq(auditEvent.targetType, "connection"),
            eq(auditEvent.targetId, connection.id),
          ),
          and(
            eq(auditEvent.targetType, "payment"),
            inArray(
              auditEvent.targetId,
              connection.obligations.map((item) => item.id),
            ),
          ),
        ),
      )
      .orderBy(desc(auditEvent.createdAt)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(contactAccessLedger)
      .where(eq(contactAccessLedger.connectionId, connection.id)),
  ]);
  return {
    connection,
    events,
    audits,
    contactAccessCount: accessCount[0]?.count ?? 0,
  };
}

export async function addConnectionNote(input: {
  actorUserId: string;
  actorRole: AppRole;
  connectionId: string;
  note: string;
  escalate: boolean;
}): Promise<void> {
  if (!isStaffRole(input.actorRole)) throw new Error("ADMIN_FORBIDDEN");
  if (input.note.trim().length < 1 || input.note.trim().length > 2000) {
    throw new Error("CONNECTION_NOTE_INVALID");
  }
  await db.transaction(async (tx) => {
    const connection = await tx.query.introductionConnection.findFirst({
      where: eq(introductionConnection.id, input.connectionId),
    });
    if (!connection) throw new Error("CONNECTION_NOT_FOUND");
    const appended = [
      connection.internalNotes,
      `[${new Date().toISOString()}] ${input.note.trim()}`,
    ]
      .filter(Boolean)
      .join("\n")
      .slice(0, 4000);
    await tx
      .update(introductionConnection)
      .set({
        internalNotes: appended,
        ...(input.escalate ? { escalatedAt: new Date() } : {}),
      })
      .where(eq(introductionConnection.id, connection.id));
    await writeAudit(tx, {
      actor: { kind: "user", userId: input.actorUserId },
      action: input.escalate
        ? "connection.escalated"
        : "connection.note_added",
      targetType: "connection",
      targetId: connection.id,
      metadata: { noteAdded: true },
    });
  });
}

export async function cancelConnectionAsAdmin(input: {
  actorUserId: string;
  actorRole: AppRole;
  connectionId: string;
  reason: string;
}): Promise<void> {
  if (input.actorRole !== "admin") throw new Error("ADMIN_FORBIDDEN");
  const refunds: string[] = [];
  await db.transaction(async (tx) => {
    await lockConnection(tx, input.connectionId);
    const connection = await tx.query.introductionConnection.findFirst({
      where: eq(introductionConnection.id, input.connectionId),
    });
    if (!connection) throw new Error("CONNECTION_NOT_FOUND");
    const obligations = await tx
      .select()
      .from(paymentObligation)
      .where(eq(paymentObligation.connectionId, connection.id));
    const paid = obligations.filter((item) => item.state === "paid");
    const next = afterStaffCancellation(
      connection.status as ConnectionStatus,
      paid.length,
      input.reason,
    );
    const now = new Date();
    await tx
      .update(introductionConnection)
      .set({
        status: next,
        cancelledAt: now,
        cancelledReason: input.reason.trim(),
        closedAt: next === "cancelled" ? now : null,
      })
      .where(eq(introductionConnection.id, connection.id));
    await tx
      .update(paymentObligation)
      .set({ state: "cancelled" })
      .where(
        and(
          eq(paymentObligation.connectionId, connection.id),
          inArray(paymentObligation.state, [
            "pending",
            "processing",
            "failed",
          ]),
        ),
      );
    for (const obligation of paid) {
      refunds.push(
        await createRefundRequestInTransaction(tx, {
          obligation,
          kind: "staff_cancellation",
          reason: input.reason,
          actor: { kind: "admin", userId: input.actorUserId },
        }),
      );
    }
    await notifyConnectionParticipants(tx, {
      connectionId: connection.id,
      proposalId: connection.proposalId,
      type: "connection_payment_closed",
      title: "이번 연결 절차가 종료되었어요",
      body: "운영 확인에 따라 연결 절차가 종료되었습니다. 필요한 환불은 별도로 처리됩니다.",
      event: "admin-cancelled",
    });
    await writeAudit(tx, {
      actor: { kind: "user", userId: input.actorUserId },
      action: "connection.cancelled.admin",
      targetType: "connection",
      targetId: connection.id,
      metadata: {
        reasonProvided: true,
        paidParticipantCount: paid.length,
        toStatus: next,
      },
    });
  });
  for (const refundRequestId of refunds) {
    await processRefundRequest({ refundRequestId });
  }
}

export async function requestExceptionalRefundAsAdmin(input: {
  actorUserId: string;
  actorRole: AppRole;
  obligationId: string;
  reason: string;
  fakeScenario?: FakeRefundScenario;
}): Promise<void> {
  if (input.actorRole !== "admin") throw new Error("ADMIN_FORBIDDEN");
  if (input.reason.trim().length < 10) {
    throw new Error("REFUND_REASON_REQUIRED");
  }
  const refundId = await db.transaction(async (tx) => {
    const obligation = await tx.query.paymentObligation.findFirst({
      where: eq(paymentObligation.id, input.obligationId),
    });
    if (!obligation || obligation.state !== "paid") {
      throw new Error("REFUND_NOT_AVAILABLE");
    }
    await lockConnection(tx, obligation.connectionId);
    await tx
      .update(introductionConnection)
      .set({ status: "refund_pending" })
      .where(eq(introductionConnection.id, obligation.connectionId));
    return createRefundRequestInTransaction(tx, {
      obligation,
      kind: "exceptional",
      reason: input.reason,
      actor: { kind: "admin", userId: input.actorUserId },
    });
  });
  await processRefundRequest({
    refundRequestId: refundId,
    ...(input.fakeScenario ? { fakeScenario: input.fakeScenario } : {}),
  });
}

export async function retryRefundAsAdmin(input: {
  actorUserId: string;
  actorRole: AppRole;
  refundRequestId: string;
  fakeScenario?: FakeRefundScenario;
}): Promise<void> {
  if (input.actorRole !== "admin") throw new Error("ADMIN_FORBIDDEN");
  const result = await processRefundRequest({
    refundRequestId: input.refundRequestId,
    ...(input.fakeScenario ? { fakeScenario: input.fakeScenario } : {}),
  });
  await db.transaction(async (tx) => {
    await writeAudit(tx, {
      actor: { kind: "user", userId: input.actorUserId },
      action: "refund.retry.admin",
      targetType: "refund",
      targetId: input.refundRequestId,
      metadata: { result },
    });
  });
}

export async function listPaymentEventsForAdmin(actorRole: AppRole) {
  if (actorRole !== "admin") throw new Error("ADMIN_FORBIDDEN");
  return db
    .select()
    .from(paymentEvent)
    .orderBy(desc(paymentEvent.createdAt))
    .limit(200);
}

export async function listRefundsForStaff(actorRole: AppRole) {
  if (!isStaffRole(actorRole)) throw new Error("ADMIN_FORBIDDEN");
  return db
    .select({
      id: refundRequest.id,
      obligationId: refundRequest.obligationId,
      kind: refundRequest.kind,
      status: refundRequest.status,
      amount: refundRequest.amount,
      currency: refundRequest.currency,
      failureCode: refundRequest.failureCode,
      requestedAt: refundRequest.requestedAt,
    })
    .from(refundRequest)
    .orderBy(desc(refundRequest.requestedAt))
    .limit(200);
}

export async function listPaymentsForStaff(actorRole: AppRole) {
  if (!isStaffRole(actorRole)) throw new Error("ADMIN_FORBIDDEN");
  return db
    .select({
      id: paymentObligation.id,
      connectionId: paymentObligation.connectionId,
      proposalId: paymentObligation.proposalId,
      state: paymentObligation.state,
      provider: paymentObligation.provider,
      amount: paymentObligation.amount,
      currency: paymentObligation.currency,
      paymentDeadline: paymentObligation.paymentDeadline,
      paidAt: paymentObligation.paidAt,
      providerReference: paymentObligation.providerPaymentKey,
    })
    .from(paymentObligation)
    .orderBy(desc(paymentObligation.createdAt))
    .limit(300);
}

export async function getPaymentForStaff(input: {
  actorRole: AppRole;
  obligationId: string;
}) {
  if (!isStaffRole(input.actorRole)) throw new Error("ADMIN_FORBIDDEN");
  const obligation = await db.query.paymentObligation.findFirst({
    where: eq(paymentObligation.id, input.obligationId),
    with: { attempts: true, refunds: true },
  });
  if (!obligation) return null;
  const connection = await db.query.introductionConnection.findFirst({
    where: eq(introductionConnection.id, obligation.connectionId),
  });
  return { obligation, connection };
}

export async function storeAndProcessPaymentEvent(input: {
  providerEventId: string;
  eventType: string;
  occurredAt: Date | null;
  orderId: string;
  paymentKey: string;
  reportedStatus: string;
}): Promise<"processed" | "duplicate" | "ignored"> {
  const config = getConnectionConfig();
  if (config.provider !== "toss" || !config.tossWebhookEnabled) {
    throw new Error("PAYMENT_WEBHOOK_DISABLED");
  }
  const eventId = randomUUID();
  const inserted = await db
    .insert(paymentEvent)
    .values({
      id: eventId,
      provider: "toss",
      providerEventId: input.providerEventId,
      eventType: input.eventType,
      orderId: input.orderId,
      providerPaymentKey: input.paymentKey,
      status: "received",
      summary: { reportedStatus: input.reportedStatus },
      occurredAt: input.occurredAt,
    })
    .onConflictDoNothing({
      target: [paymentEvent.provider, paymentEvent.providerEventId],
    })
    .returning({ id: paymentEvent.id });
  if (inserted.length === 0) return "duplicate";
  if (input.eventType !== "PAYMENT_STATUS_CHANGED") {
    await db
      .update(paymentEvent)
      .set({ status: "ignored", processedAt: new Date() })
      .where(eq(paymentEvent.id, eventId));
    return "ignored";
  }
  const [row] = await db
    .select({
      attempt: paymentAttempt,
      obligation: paymentObligation,
    })
    .from(paymentAttempt)
    .innerJoin(
      paymentObligation,
      eq(paymentObligation.id, paymentAttempt.obligationId),
    )
    .where(eq(paymentAttempt.orderId, input.orderId))
    .limit(1);
  if (!row) {
    await db
      .update(paymentEvent)
      .set({
        status: "failed",
        failureCode: "PAYMENT_ATTEMPT_NOT_FOUND",
        processedAt: new Date(),
      })
      .where(eq(paymentEvent.id, eventId));
    throw new Error("PAYMENT_ATTEMPT_NOT_FOUND");
  }
  try {
    const provider = getPaymentProvider();
    const verified = await provider.lookup({
      paymentKey: input.paymentKey,
      orderId: input.orderId,
      expectedAmount: row.attempt.expectedAmount,
      expectedCurrency: "KRW",
    });
    let automaticRefundId: string | undefined;
    if (verified.status === "DONE") {
      const finalization = await finalizeVerifiedPayment({
        actor: { kind: "system" },
        attemptId: row.attempt.id,
        verified,
      });
      automaticRefundId = finalization.refundRequestId;
    }
    await db.transaction(async (tx) => {
      await tx
        .update(paymentEvent)
        .set({ status: "processed", processedAt: new Date(), failureCode: null })
        .where(eq(paymentEvent.id, eventId));
      await writeAudit(tx, {
        actor: { kind: "system" },
        action: "payment_event.processed",
        targetType: "payment_event",
        targetId: eventId,
        metadata: {
          eventType: input.eventType,
          verifiedStatus: verified.status,
        },
      });
    });
    if (automaticRefundId) {
      await processRefundRequest({ refundRequestId: automaticRefundId });
    }
    return "processed";
  } catch (error) {
    const code =
      error instanceof PaymentProviderError
        ? error.code
        : "PAYMENT_EVENT_PROCESSING_FAILED";
    await db
      .update(paymentEvent)
      .set({
        status: "failed",
        failureCode: code,
        retryCount: sql`${paymentEvent.retryCount} + 1`,
      })
      .where(eq(paymentEvent.id, eventId));
    throw new Error(code);
  }
}
