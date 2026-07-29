import "server-only";

import { createHash, randomUUID } from "node:crypto";

import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";

import { getServerEnv } from "@/config/env";
import { db } from "@/db/client";
import {
  account,
  auditEvent,
  connectionParticipant,
  contactAccessLedger,
  contactShareConsent,
  dataExportRequest,
  dataLifecycleEvent,
  deletionRequest,
  feedbackRequest,
  feedbackRevision,
  introductionConnection,
  introductionFeedback,
  introductionParticipant,
  introductionProposal,
  introductionSnapshot,
  matchingPause,
  memberProfile,
  memberReport,
  moderationCase,
  notification,
  notificationOutbox,
  operationalJob,
  paymentObligation,
  profilePhoto,
  profileRevision,
  profileSection,
  refundRequest,
  reportEvidence,
  session,
  supportMessage,
  supportRequest,
  user,
} from "@/db/schema";
import { createPrivatePhotoStorage } from "@/features/profile/storage";

import { createDataExportToken } from "./token";

type DatabaseTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const ACTIVE_FINANCIAL_STATES = [
  "awaiting_contact_consent",
  "awaiting_payments",
  "partially_paid",
  "fully_paid",
  "cancellation_pending",
  "refund_pending",
] as const;

async function audit(
  tx: DatabaseTransaction,
  input: {
    actorUserId: string | null;
    actorKind: "user" | "system";
    action: string;
    targetType: "deletion" | "export" | "lifecycle";
    targetId: string;
    metadata?: Record<string, unknown>;
  },
) {
  await tx.insert(auditEvent).values({
    id: randomUUID(),
    actorUserId: input.actorUserId,
    actorKind: input.actorKind,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    metadata: input.metadata ?? {},
  });
}

async function notify(
  tx: DatabaseTransaction,
  input: {
    userId: string;
    type: "deletion_request_received" | "data_export_ready";
    title: string;
    body: string;
    dedupeKey: string;
  },
) {
  await tx
    .insert(notification)
    .values({
      id: randomUUID(),
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      dedupeKey: input.dedupeKey,
    })
    .onConflictDoNothing();
  await tx
    .insert(notificationOutbox)
    .values({
      id: randomUUID(),
      userId: input.userId,
      eventType: input.type,
      payload: {},
      status: "disabled",
      dedupeKey: input.dedupeKey,
    })
    .onConflictDoNothing();
}

export async function requestOwnDeletion(input: {
  actorUserId: string;
  reason?: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const eligibleAt = new Date(
    now.getTime() +
      getServerEnv().DATA_DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000,
  );
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from "user" where id = ${input.actorUserId} for update`,
    );
    const subject = await tx.query.user.findFirst({
      where: and(
        eq(user.id, input.actorUserId),
        eq(user.role, "member"),
        ne(user.accountStatus, "deleted"),
      ),
    });
    if (!subject) throw new Error("MEMBER_NOT_FOUND");
    const profile = await tx.query.memberProfile.findFirst({
      where: eq(memberProfile.userId, input.actorUserId),
    });
    if (!profile) throw new Error("PROFILE_NOT_FOUND");
    const existing = await tx.query.deletionRequest.findFirst({
      where: eq(deletionRequest.userId, input.actorUserId),
    });
    if (
      existing &&
      ["requested", "scheduled", "anonymized"].includes(existing.status)
    ) {
      if (existing.status !== "anonymized" && profile.status !== "paused") {
        await tx
          .update(memberProfile)
          .set({ status: "paused" })
          .where(eq(memberProfile.id, profile.id));
      }
      return existing;
    }
    const requestId = existing?.id ?? randomUUID();
    if (existing) {
      await tx
        .update(deletionRequest)
        .set({
          status: "scheduled",
          reason: input.reason ?? null,
          requestedAt: now,
          eligibleAt,
          processedAt: null,
        })
        .where(eq(deletionRequest.id, requestId));
    } else {
      await tx.insert(deletionRequest).values({
        id: requestId,
        userId: input.actorUserId,
        status: "scheduled",
        reason: input.reason ?? null,
        requestedAt: now,
        eligibleAt,
      });
    }
    await tx
      .update(memberProfile)
      .set({ status: "paused" })
      .where(eq(memberProfile.id, profile.id));
    const activePause = await tx.query.matchingPause.findFirst({
      where: and(
        eq(matchingPause.profileId, profile.id),
        isNull(matchingPause.resumedAt),
      ),
    });
    if (!activePause) {
      await tx.insert(matchingPause).values({
        id: randomUUID(),
        profileId: profile.id,
        actorUserId: input.actorUserId,
        reason: "회원의 계정 삭제 요청에 따라 매칭을 즉시 중단했습니다.",
        startedAt: now,
      });
    }
    const activeProposals = await tx
      .select({ id: introductionParticipant.proposalId })
      .from(introductionParticipant)
      .innerJoin(
        introductionProposal,
        eq(introductionProposal.id, introductionParticipant.proposalId),
      )
      .where(
        and(
          eq(introductionParticipant.memberProfileId, profile.id),
          inArray(introductionProposal.status, ["draft", "ready", "sent"]),
        ),
      );
    if (activeProposals.length) {
      const ids = activeProposals.map((row) => row.id);
      await tx
        .update(introductionProposal)
        .set({
          status: "cancelled",
          closedAt: now,
          cancelledReason:
            "회원의 계정 삭제 요청으로 소개 진행을 안전하게 종료했습니다.",
        })
        .where(inArray(introductionProposal.id, ids));
      await tx
        .update(introductionParticipant)
        .set({ active: false })
        .where(inArray(introductionParticipant.proposalId, ids));
    }
    const financialConnections = await tx
      .select({ id: introductionConnection.id })
      .from(introductionConnection)
      .innerJoin(
        connectionParticipant,
        eq(connectionParticipant.connectionId, introductionConnection.id),
      )
      .where(
        and(
          eq(connectionParticipant.userId, input.actorUserId),
          inArray(introductionConnection.status, ACTIVE_FINANCIAL_STATES),
        ),
      );
    if (financialConnections.length) {
      await tx
        .update(introductionConnection)
        .set({ escalatedAt: now })
        .where(
          inArray(
            introductionConnection.id,
            financialConnections.map((row) => row.id),
          ),
        );
    }
    await tx.insert(dataLifecycleEvent).values({
      id: randomUUID(),
      deletionRequestId: requestId,
      subjectUserId: input.actorUserId,
      actorUserId: input.actorUserId,
      actorKind: "user",
      action: "deletion_requested_and_matching_paused",
      category: "authentication",
      details: {
        eligibleAt: eligibleAt.toISOString(),
        cancelledProposalCount: activeProposals.length,
        escalatedConnectionCount: financialConnections.length,
      },
    });
    await notify(tx, {
      userId: input.actorUserId,
      type: "deletion_request_received",
      title: "계정 삭제 요청을 접수했어요",
      body: "매칭은 즉시 중단되었으며, 보존 의무를 확인한 뒤 안전하게 처리합니다.",
      dedupeKey: `deletion:${requestId}:received`,
    });
    await audit(tx, {
      actorUserId: input.actorUserId,
      actorKind: "user",
      action: "deletion.requested",
      targetType: "deletion",
      targetId: requestId,
      metadata: {
        eligibleAt: eligibleAt.toISOString(),
        cancelledProposalCount: activeProposals.length,
        escalatedConnectionCount: financialConnections.length,
      },
    });
    return {
      id: requestId,
      status: "scheduled",
      eligibleAt,
    };
  });
}

export async function getOwnDeletionRequest(actorUserId: string) {
  return db.query.deletionRequest.findFirst({
    where: eq(deletionRequest.userId, actorUserId),
  });
}

export async function requestOwnDataExport(input: {
  actorUserId: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  return db.transaction(async (tx) => {
    const subject = await tx.query.user.findFirst({
      where: and(
        eq(user.id, input.actorUserId),
        eq(user.role, "member"),
        ne(user.accountStatus, "deleted"),
      ),
    });
    if (!subject) throw new Error("MEMBER_NOT_FOUND");
    const recent = await tx.query.dataExportRequest.findFirst({
      where: and(
        eq(dataExportRequest.userId, input.actorUserId),
        inArray(dataExportRequest.status, ["queued", "processing", "ready"]),
      ),
      orderBy: desc(dataExportRequest.requestedAt),
    });
    if (recent && recent.status !== "ready") return recent;
    if (
      recent?.downloadExpiresAt &&
      recent.downloadExpiresAt.getTime() > now.getTime()
    ) {
      return recent;
    }
    const exportId = randomUUID();
    await tx.insert(dataExportRequest).values({
      id: exportId,
      userId: input.actorUserId,
      requestedAt: now,
    });
    await tx
      .insert(operationalJob)
      .values({
        id: randomUUID(),
        type: "export_generation",
        dedupeKey: `export:${exportId}`,
        payload: { exportId },
        runAfter: now,
      })
      .onConflictDoNothing();
    await audit(tx, {
      actorUserId: input.actorUserId,
      actorKind: "user",
      action: "export.requested",
      targetType: "export",
      targetId: exportId,
    });
    return { id: exportId, status: "queued", requestedAt: now };
  });
}

export async function listOwnDataExports(actorUserId: string, now = new Date()) {
  const rows = await db
    .select()
    .from(dataExportRequest)
    .where(eq(dataExportRequest.userId, actorUserId))
    .orderBy(desc(dataExportRequest.requestedAt))
    .limit(20);
  return rows.map((row) => ({
    ...row,
    downloadUrl:
      row.status === "ready" &&
      row.downloadExpiresAt &&
      row.downloadExpiresAt > now
        ? `/api/settings/data-export/${row.id}?token=${encodeURIComponent(
            createDataExportToken({
              exportId: row.id,
              userId: actorUserId,
              expiresAt: row.downloadExpiresAt.getTime(),
            }),
          )}`
        : null,
  }));
}

async function buildExportPayload(
  tx: DatabaseTransaction,
  userId: string,
  generatedAt: Date,
) {
  const subject = await tx.query.user.findFirst({
    where: eq(user.id, userId),
    columns: {
      id: true,
      name: true,
      email: true,
      phoneNumber: true,
      phoneNumberVerified: true,
      birthDate: true,
      gender: true,
      desiredGender: true,
      activityRegion: true,
      affiliation: true,
      occupation: true,
      marketingConsent: true,
      accountStatus: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!subject) throw new Error("EXPORT_SUBJECT_NOT_FOUND");
  const profile = await tx.query.memberProfile.findFirst({
    where: eq(memberProfile.userId, userId),
  });
  const revisions = profile
    ? await tx
        .select()
        .from(profileRevision)
        .where(eq(profileRevision.profileId, profile.id))
        .orderBy(asc(profileRevision.revisionNumber))
    : [];
  const revisionIds = revisions.map((row) => row.id);
  const sections = revisionIds.length
    ? await tx
        .select()
        .from(profileSection)
        .where(inArray(profileSection.revisionId, revisionIds))
        .orderBy(profileSection.revisionId, profileSection.section)
    : [];
  const photos = profile
    ? await tx
        .select({
          id: profilePhoto.id,
          position: profilePhoto.position,
          contentType: profilePhoto.contentType,
          byteSize: profilePhoto.byteSize,
          checksumSha256: profilePhoto.checksumSha256,
          removedAt: profilePhoto.removedAt,
          createdAt: profilePhoto.createdAt,
        })
        .from(profilePhoto)
        .where(eq(profilePhoto.profileId, profile.id))
    : [];
  const participantRows = profile
    ? await tx
        .select()
        .from(introductionParticipant)
        .where(eq(introductionParticipant.memberProfileId, profile.id))
    : [];
  const proposalIds = participantRows.map((row) => row.proposalId);
  const snapshots = profile
    ? await tx
        .select()
        .from(introductionSnapshot)
        .where(eq(introductionSnapshot.recipientProfileId, profile.id))
    : [];
  const connections = await tx
    .select({
      connectionId: introductionConnection.id,
      proposalId: introductionConnection.proposalId,
      status: introductionConnection.status,
      paymentDeadline: introductionConnection.paymentDeadline,
      fullyPaidAt: introductionConnection.fullyPaidAt,
      contactReleasedAt: introductionConnection.contactReleasedAt,
      closedAt: introductionConnection.closedAt,
    })
    .from(connectionParticipant)
    .innerJoin(
      introductionConnection,
      eq(introductionConnection.id, connectionParticipant.connectionId),
    )
    .where(eq(connectionParticipant.userId, userId));
  const connectionIds = connections.map((row) => row.connectionId);
  const consents = connectionIds.length
    ? await tx
        .select({
          id: contactShareConsent.id,
          connectionId: contactShareConsent.connectionId,
          contactMethod: contactShareConsent.contactMethod,
          status: contactShareConsent.status,
          maskedValue: contactShareConsent.maskedValue,
          consentTextVersion: contactShareConsent.consentTextVersion,
          consentedAt: contactShareConsent.consentedAt,
          withdrawnAt: contactShareConsent.withdrawnAt,
        })
        .from(contactShareConsent)
        .innerJoin(
          connectionParticipant,
          and(
            eq(
              connectionParticipant.connectionId,
              contactShareConsent.connectionId,
            ),
            eq(
              connectionParticipant.memberProfileId,
              contactShareConsent.memberProfileId,
            ),
          ),
        )
        .where(eq(connectionParticipant.userId, userId))
    : [];
  const obligations = await tx
    .select({
      id: paymentObligation.id,
      connectionId: paymentObligation.connectionId,
      proposalId: paymentObligation.proposalId,
      provider: paymentObligation.provider,
      state: paymentObligation.state,
      currency: paymentObligation.currency,
      amount: paymentObligation.amount,
      productDescription: paymentObligation.productDescription,
      paymentDeadline: paymentObligation.paymentDeadline,
      providerStatus: paymentObligation.providerStatus,
      paidAt: paymentObligation.paidAt,
      refundedAt: paymentObligation.refundedAt,
      createdAt: paymentObligation.createdAt,
    })
    .from(paymentObligation)
    .where(eq(paymentObligation.userId, userId));
  const obligationIds = obligations.map((row) => row.id);
  const refunds = obligationIds.length
    ? await tx
        .select({
          id: refundRequest.id,
          obligationId: refundRequest.obligationId,
          provider: refundRequest.provider,
          kind: refundRequest.kind,
          status: refundRequest.status,
          reason: refundRequest.reason,
          amount: refundRequest.amount,
          currency: refundRequest.currency,
          requestedAt: refundRequest.requestedAt,
          completedAt: refundRequest.completedAt,
          failedAt: refundRequest.failedAt,
        })
        .from(refundRequest)
        .where(inArray(refundRequest.obligationId, obligationIds))
    : [];
  const accesses = await tx
    .select({
      id: contactAccessLedger.id,
      proposalId: contactAccessLedger.proposalId,
      connectionId: contactAccessLedger.connectionId,
      accessType: contactAccessLedger.accessType,
      accessKind: contactAccessLedger.accessKind,
      createdAt: contactAccessLedger.createdAt,
    })
    .from(contactAccessLedger)
    .where(eq(contactAccessLedger.viewerUserId, userId));
  const feedback = await tx
    .select({
      requestId: feedbackRequest.id,
      checkpoint: feedbackRequest.checkpoint,
      state: feedbackRequest.state,
      dueAt: feedbackRequest.dueAt,
      completedAt: feedbackRequest.completedAt,
      revisionNumber: feedbackRevision.revisionNumber,
      answers: feedbackRevision.answers,
      revisionCreatedAt: feedbackRevision.createdAt,
    })
    .from(feedbackRequest)
    .leftJoin(
      introductionFeedback,
      eq(introductionFeedback.requestId, feedbackRequest.id),
    )
    .leftJoin(
      feedbackRevision,
      eq(feedbackRevision.feedbackId, introductionFeedback.id),
    )
    .where(eq(feedbackRequest.userId, userId));
  const reports = await tx
    .select({
      id: memberReport.id,
      proposalId: memberReport.proposalId,
      category: memberReport.category,
      severity: memberReport.severity,
      description: memberReport.description,
      occurredAt: memberReport.occurredAt,
      details: memberReport.details,
      createdAt: memberReport.createdAt,
      caseStatus: moderationCase.status,
    })
    .from(memberReport)
    .leftJoin(moderationCase, eq(moderationCase.reportId, memberReport.id))
    .where(eq(memberReport.reporterUserId, userId));
  const reportIds = reports.map((row) => row.id);
  const evidence = reportIds.length
    ? await tx
        .select({
          id: reportEvidence.id,
          reportId: reportEvidence.reportId,
          contentType: reportEvidence.contentType,
          byteSize: reportEvidence.byteSize,
          checksumSha256: reportEvidence.checksumSha256,
          scanStatus: reportEvidence.scanStatus,
          createdAt: reportEvidence.createdAt,
        })
        .from(reportEvidence)
        .where(inArray(reportEvidence.reportId, reportIds))
    : [];
  const ownSupport = await tx
    .select()
    .from(supportRequest)
    .where(eq(supportRequest.userId, userId));
  const supportIds = ownSupport.map((row) => row.id);
  const messages = supportIds.length
    ? await tx
        .select()
        .from(supportMessage)
        .where(
          and(
            inArray(supportMessage.requestId, supportIds),
            ne(supportMessage.kind, "internal_note"),
          ),
        )
    : [];
  return {
    schemaVersion: "phase5-v1",
    generatedAt: generatedAt.toISOString(),
    scopeNote:
      "본인 데이터만 포함하며 상대 회원의 비공개 응답, 피드백, 운영 메모는 제외됩니다.",
    account: subject,
    profile: {
      summary: profile,
      revisions,
      sections,
      photos,
    },
    introductions: {
      participantResponses: participantRows,
      receivedSnapshots: snapshots,
      proposalIds,
      connections,
      contactConsents: consents,
      contactAccessHistory: accesses,
    },
    payments: { obligations, refunds },
    feedback,
    reports: { submitted: reports, evidenceMetadata: evidence },
    support: { requests: ownSupport, messages },
  };
}

export async function processDataExport(
  exportId: string,
  now = new Date(),
) {
  const prepared = await db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from data_export_request where id = ${exportId} for update`,
    );
    const request = await tx.query.dataExportRequest.findFirst({
      where: eq(dataExportRequest.id, exportId),
    });
    if (!request) throw new Error("EXPORT_NOT_FOUND");
    if (request.status === "ready") return { alreadyReady: true as const };
    if (!["queued", "failed"].includes(request.status)) {
      throw new Error("EXPORT_STATE_INVALID");
    }
    await tx
      .update(dataExportRequest)
      .set({
        status: "processing",
        processingAt: now,
        failureCode: null,
      })
      .where(eq(dataExportRequest.id, exportId));
    const payload = await buildExportPayload(tx, request.userId, now);
    return {
      alreadyReady: false as const,
      userId: request.userId,
      bytes: new TextEncoder().encode(JSON.stringify(payload, null, 2)),
    };
  });
  if (prepared.alreadyReady) return { status: "ready" as const };
  const storageKey = randomUUID();
  const storage = createPrivatePhotoStorage();
  try {
    await storage.put(storageKey, {
      bytes: prepared.bytes,
      contentType: "application/json",
    });
    const checksumSha256 = createHash("sha256")
      .update(prepared.bytes)
      .digest("hex");
    const expiresAt = new Date(
      now.getTime() +
        getServerEnv().DATA_EXPORT_EXPIRY_HOURS * 60 * 60 * 1000,
    );
    await db.transaction(async (tx) => {
      await tx
        .update(dataExportRequest)
        .set({
          status: "ready",
          storageKey,
          byteSize: prepared.bytes.byteLength,
          checksumSha256,
          readyAt: now,
          downloadExpiresAt: expiresAt,
          failureCode: null,
        })
        .where(
          and(
            eq(dataExportRequest.id, exportId),
            eq(dataExportRequest.status, "processing"),
          ),
        );
      await notify(tx, {
        userId: prepared.userId,
        type: "data_export_ready",
        title: "데이터 내보내기가 준비됐어요",
        body: "설정에서 만료 전에 안전하게 내려받아 주세요.",
        dedupeKey: `export:${exportId}:ready`,
      });
      await audit(tx, {
        actorUserId: null,
        actorKind: "system",
        action: "export.ready",
        targetType: "export",
        targetId: exportId,
        metadata: {
          byteSize: prepared.bytes.byteLength,
          expiresAt: expiresAt.toISOString(),
        },
      });
    });
    return { status: "ready" as const, expiresAt };
  } catch (error) {
    await db
      .update(dataExportRequest)
      .set({ status: "failed", failureCode: "EXPORT_GENERATION_FAILED" })
      .where(eq(dataExportRequest.id, exportId));
    throw error;
  }
}

export async function getOwnReadyExport(input: {
  actorUserId: string;
  exportId: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from data_export_request where id = ${input.exportId} for update`,
    );
    const request = await tx.query.dataExportRequest.findFirst({
      where: and(
        eq(dataExportRequest.id, input.exportId),
        eq(dataExportRequest.userId, input.actorUserId),
      ),
    });
    if (
      !request ||
      request.status !== "ready" ||
      !request.storageKey ||
      !request.downloadExpiresAt
    ) {
      return null;
    }
    if (request.downloadExpiresAt <= now) {
      await tx
        .update(dataExportRequest)
        .set({ status: "expired" })
        .where(eq(dataExportRequest.id, request.id));
      return null;
    }
    await tx
      .update(dataExportRequest)
      .set({
        accessCount: sql`${dataExportRequest.accessCount} + 1`,
        lastAccessedAt: now,
      })
      .where(eq(dataExportRequest.id, request.id));
    await audit(tx, {
      actorUserId: input.actorUserId,
      actorKind: "user",
      action: "export.downloaded",
      targetType: "export",
      targetId: request.id,
    });
    return request;
  });
}

export type LifecycleCandidate = {
  requestId: string;
  userId: string;
  eligibleAt: Date;
  activeSafetyCaseCount: number;
  activeFinancialConnectionCount: number;
};

export async function inspectDeletionCandidates(
  now = new Date(),
): Promise<LifecycleCandidate[]> {
  const requests = await db
    .select()
    .from(deletionRequest)
    .where(
      and(
        eq(deletionRequest.status, "scheduled"),
        lte(deletionRequest.eligibleAt, now),
      ),
    );
  const candidates: LifecycleCandidate[] = [];
  for (const request of requests) {
    const profile = await db.query.memberProfile.findFirst({
      where: eq(memberProfile.userId, request.userId),
    });
    if (!profile) continue;
    const safetyRows = await db
      .select({ id: moderationCase.id })
      .from(moderationCase)
      .innerJoin(memberReport, eq(memberReport.id, moderationCase.reportId))
      .where(
        and(
          or(
            eq(memberReport.reporterUserId, request.userId),
            eq(memberReport.reportedProfileId, profile.id),
          ),
          inArray(moderationCase.status, [
            "new",
            "triaged",
            "awaiting_information",
            "under_review",
            "action_required",
            "escalated",
            "reopened",
          ]),
        ),
      );
    const financialRows = await db
      .select({ id: introductionConnection.id })
      .from(introductionConnection)
      .innerJoin(
        connectionParticipant,
        eq(connectionParticipant.connectionId, introductionConnection.id),
      )
      .where(
        and(
          eq(connectionParticipant.userId, request.userId),
          inArray(introductionConnection.status, ACTIVE_FINANCIAL_STATES),
        ),
      );
    candidates.push({
      requestId: request.id,
      userId: request.userId,
      eligibleAt: request.eligibleAt,
      activeSafetyCaseCount: safetyRows.length,
      activeFinancialConnectionCount: financialRows.length,
    });
  }
  return candidates;
}

function anonymizedPhone(userId: string): string {
  const digits = createHash("sha256")
    .update(userId)
    .digest("hex")
    .replace(/[a-f]/g, (value) => String(value.charCodeAt(0) % 10))
    .slice(0, 11);
  return `+999${digits}`;
}

export async function runDataLifecycle(input: {
  apply: boolean;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const candidates = await inspectDeletionCandidates(now);
  if (!input.apply) {
    return {
      mode: "dry-run" as const,
      candidates,
      eligible: candidates.filter(
        (row) =>
          row.activeSafetyCaseCount === 0 &&
          row.activeFinancialConnectionCount === 0,
      ).length,
      held: candidates.filter(
        (row) =>
          row.activeSafetyCaseCount > 0 ||
          row.activeFinancialConnectionCount > 0,
      ).length,
    };
  }
  const storage = createPrivatePhotoStorage();
  let anonymized = 0;
  let held = 0;
  for (const candidate of candidates) {
    if (
      candidate.activeSafetyCaseCount > 0 ||
      candidate.activeFinancialConnectionCount > 0
    ) {
      held += 1;
      await db.insert(dataLifecycleEvent).values({
        id: randomUUID(),
        deletionRequestId: candidate.requestId,
        subjectUserId: candidate.userId,
        actorUserId: null,
        actorKind: "system",
        action: "deletion_held_for_protected_records",
        category:
          candidate.activeSafetyCaseCount > 0
            ? "safety"
            : "payments_and_refunds",
        details: {
          activeSafetyCaseCount: candidate.activeSafetyCaseCount,
          activeFinancialConnectionCount:
            candidate.activeFinancialConnectionCount,
        },
      });
      continue;
    }
    const photoKeys = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select id from deletion_request where id = ${candidate.requestId} for update`,
      );
      const current = await tx.query.deletionRequest.findFirst({
        where: and(
          eq(deletionRequest.id, candidate.requestId),
          eq(deletionRequest.status, "scheduled"),
        ),
      });
      if (!current || current.eligibleAt > now) return null;
      const profile = await tx.query.memberProfile.findFirst({
        where: eq(memberProfile.userId, candidate.userId),
      });
      if (!profile) return null;
      const photos = await tx
        .select({ storageKey: profilePhoto.storageKey })
        .from(profilePhoto)
        .where(eq(profilePhoto.profileId, profile.id));
      const revisions = await tx
        .select({ id: profileRevision.id })
        .from(profileRevision)
        .where(eq(profileRevision.profileId, profile.id));
      if (revisions.length) {
        await tx
          .update(profileSection)
          .set({
            payload: {
              redacted: true,
              reason: "account_deletion",
            },
            isComplete: 0,
          })
          .where(
            inArray(
              profileSection.revisionId,
              revisions.map((row) => row.id),
            ),
          );
      }
      await tx
        .update(profilePhoto)
        .set({ removedAt: now })
        .where(eq(profilePhoto.profileId, profile.id));
      await tx.delete(session).where(eq(session.userId, candidate.userId));
      await tx.delete(account).where(eq(account.userId, candidate.userId));
      await tx
        .update(memberProfile)
        .set({ status: "paused", completionPercent: 0 })
        .where(eq(memberProfile.id, profile.id));
      await tx
        .update(user)
        .set({
          name: "삭제된 회원",
          email: `deleted-${candidate.userId}@deleted.invalid`,
          image: null,
          phoneNumber: anonymizedPhone(candidate.userId),
          phoneNumberVerified: false,
          birthDate: "1900-01-01",
          gender: "non_binary",
          desiredGender: "all",
          activityRegion: "삭제됨",
          affiliation: "",
          occupation: "",
          marketingConsent: false,
          accountStatus: "deleted",
        })
        .where(eq(user.id, candidate.userId));
      await tx
        .update(deletionRequest)
        .set({ status: "anonymized", processedAt: now })
        .where(eq(deletionRequest.id, candidate.requestId));
      await tx.insert(dataLifecycleEvent).values([
        {
          id: randomUUID(),
          deletionRequestId: candidate.requestId,
          subjectUserId: candidate.userId,
          actorUserId: null,
          actorKind: "system",
          action: "authentication_identifiers_anonymized",
          category: "authentication",
          details: {},
        },
        {
          id: randomUUID(),
          deletionRequestId: candidate.requestId,
          subjectUserId: candidate.userId,
          actorUserId: null,
          actorKind: "system",
          action: "profile_redacted_and_storage_scheduled",
          category: "profile_and_photos",
          details: { photoCount: photos.length },
        },
      ]);
      await audit(tx, {
        actorUserId: null,
        actorKind: "system",
        action: "lifecycle.user_anonymized",
        targetType: "lifecycle",
        targetId: candidate.requestId,
        metadata: {
          financialRecordsPreserved: true,
          safetyRecordsPreserved: true,
          auditRecordsPreserved: true,
        },
      });
      return photos.map((row) => row.storageKey);
    });
    if (!photoKeys) continue;
    for (const key of photoKeys) await storage.delete(key);
    anonymized += 1;
  }
  return {
    mode: "apply" as const,
    candidates: candidates.length,
    anonymized,
    held,
  };
}

export async function getDataGovernanceDashboard(actorRole: string) {
  if (actorRole !== "admin") throw new Error("ADMIN_REQUIRED");
  const [deletions, exports, recentEvents] = await Promise.all([
    db
      .select()
      .from(deletionRequest)
      .orderBy(desc(deletionRequest.requestedAt))
      .limit(200),
    db
      .select({
        id: dataExportRequest.id,
        userId: dataExportRequest.userId,
        status: dataExportRequest.status,
        requestedAt: dataExportRequest.requestedAt,
        readyAt: dataExportRequest.readyAt,
        downloadExpiresAt: dataExportRequest.downloadExpiresAt,
        failureCode: dataExportRequest.failureCode,
      })
      .from(dataExportRequest)
      .orderBy(desc(dataExportRequest.requestedAt))
      .limit(200),
    db
      .select()
      .from(dataLifecycleEvent)
      .orderBy(desc(dataLifecycleEvent.createdAt))
      .limit(200),
  ]);
  return { deletions, exports, recentEvents };
}
