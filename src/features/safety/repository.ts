import "server-only";

import { randomUUID } from "node:crypto";

import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";

import { getServerEnv } from "@/config/env";
import { db } from "@/db/client";
import {
  auditEvent,
  connectionParticipant,
  evidenceAccessLedger,
  introductionConnection,
  introductionParticipant,
  introductionProposal,
  matchingPause,
  memberBlock,
  memberProfile,
  memberReport,
  memberSanction,
  moderationCase,
  moderationCaseEvent,
  notification,
  notificationOutbox,
  operationalJob,
  reportEvidence,
  session,
  supportMessage,
  supportRequest,
  user,
} from "@/db/schema";
import type { AppRole } from "@/features/auth/guard";
import { createPrivatePhotoStorage } from "@/features/profile/storage";
import { isStaffRole } from "@/features/profile/policy";

import {
  createMalwareScanner,
  prepareEvidence,
  type EvidenceContentType,
} from "./evidence";
import {
  canApplySanction,
  canReverseSanction,
  shouldMarkUrgent,
  type SanctionAction,
} from "./policy";
import {
  expireSanction,
  reverseSanction,
  transitionModerationCase,
  type ModerationCaseStatus,
} from "./state-machine";
import type { MemberReportSubmission } from "./validation";

type DatabaseTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function writeAudit(
  tx: DatabaseTransaction,
  input: {
    actorUserId: string | null;
    actorKind: "user" | "system";
    action: string;
    targetType:
      | "report"
      | "moderation_case"
      | "evidence"
      | "sanction"
      | "block";
    targetId: string;
    metadata: Record<string, unknown>;
  },
) {
  await tx.insert(auditEvent).values({
    id: randomUUID(),
    actorUserId: input.actorUserId,
    actorKind: input.actorKind,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    metadata: input.metadata,
  });
}

async function addNotification(
  tx: DatabaseTransaction,
  input: {
    userId: string;
    proposalId?: string;
    type: string;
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
      proposalId: input.proposalId,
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
      proposalId: input.proposalId,
      eventType: input.type,
      dedupeKey: input.dedupeKey,
      payload: input.proposalId ? { proposalId: input.proposalId } : {},
      status: "disabled",
    })
    .onConflictDoNothing();
}

async function resolveProposalPairForActor(
  tx: DatabaseTransaction,
  actorUserId: string,
  proposalId: string,
) {
  const profile = await tx.query.memberProfile.findFirst({
    where: eq(memberProfile.userId, actorUserId),
  });
  if (!profile) throw new Error("INTRODUCTION_NOT_FOUND");
  const own = await tx.query.introductionParticipant.findFirst({
    where: and(
      eq(introductionParticipant.proposalId, proposalId),
      eq(introductionParticipant.memberProfileId, profile.id),
    ),
  });
  if (!own) throw new Error("INTRODUCTION_NOT_FOUND");
  const other = await tx.query.introductionParticipant.findFirst({
    where: and(
      eq(introductionParticipant.proposalId, proposalId),
      ne(introductionParticipant.memberProfileId, profile.id),
    ),
  });
  if (!other) throw new Error("INTRODUCTION_NOT_FOUND");
  return { ownProfileId: profile.id, otherProfileId: other.memberProfileId };
}

async function resolveReportableConnection(
  tx: DatabaseTransaction,
  actorUserId: string,
  proposalId: string,
) {
  const pair = await resolveProposalPairForActor(tx, actorUserId, proposalId);
  const connection = await tx.query.introductionConnection.findFirst({
    where: eq(introductionConnection.proposalId, proposalId),
  });
  if (
    !connection ||
    !["fully_paid", "contact_revealed"].includes(connection.status)
  ) {
    throw new Error("REPORTABLE_CONNECTION_NOT_FOUND");
  }
  const participant = await tx.query.connectionParticipant.findFirst({
    where: and(
      eq(connectionParticipant.connectionId, connection.id),
      eq(connectionParticipant.userId, actorUserId),
    ),
  });
  if (!participant) throw new Error("REPORTABLE_CONNECTION_NOT_FOUND");
  return { ...pair, connection };
}

async function insertBlock(
  tx: DatabaseTransaction,
  input: {
    actorUserId: string;
    proposalId: string;
    blockerProfileId: string;
    blockedProfileId: string;
    source: "member" | "report";
    sourceReferenceId?: string;
  },
) {
  const inserted = await tx
    .insert(memberBlock)
    .values({
      blockerProfileId: input.blockerProfileId,
      blockedProfileId: input.blockedProfileId,
      createdByUserId: input.actorUserId,
      proposalId: input.proposalId,
      source: input.source,
      sourceReferenceId: input.sourceReferenceId,
    })
    .onConflictDoNothing()
    .returning({ blockerProfileId: memberBlock.blockerProfileId });
  if (inserted.length > 0) {
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      actorKind: "user",
      action: "pair.blocked",
      targetType: "block",
      targetId: `${input.blockerProfileId}:${input.blockedProfileId}`,
      metadata: {
        proposalId: input.proposalId,
        source: input.source,
      },
    });
  }
  return inserted.length > 0;
}

export async function blockOwnIntroductionPair(input: {
  actorUserId: string;
  proposalId: string;
  sourceReferenceId?: string;
}) {
  return db.transaction(async (tx) => {
    const pair = await resolveProposalPairForActor(
      tx,
      input.actorUserId,
      input.proposalId,
    );
    return insertBlock(tx, {
      actorUserId: input.actorUserId,
      proposalId: input.proposalId,
      blockerProfileId: pair.ownProfileId,
      blockedProfileId: pair.otherProfileId,
      source: input.sourceReferenceId ? "report" : "member",
      ...(input.sourceReferenceId
        ? { sourceReferenceId: input.sourceReferenceId }
        : {}),
    });
  });
}

function reportSeverity(input: MemberReportSubmission) {
  if (shouldMarkUrgent(input)) return "urgent" as const;
  if (
    [
      "harassment",
      "unwanted_sexual_behavior",
      "money_request_or_scam",
      "impersonation",
      "privacy_violation",
    ].includes(input.category)
  ) {
    return "high" as const;
  }
  if (
    ["no_show", "profile_or_photo_mismatch", "cancelled_meeting"].includes(
      input.category,
    )
  ) {
    return "medium" as const;
  }
  return "low" as const;
}

export async function submitMemberReport(input: {
  actorUserId: string;
  report: MemberReportSubmission;
}) {
  return db.transaction(async (tx) => {
    const pair = await resolveReportableConnection(
      tx,
      input.actorUserId,
      input.report.proposalId,
    );
    const severity = reportSeverity(input.report);
    const reportId = randomUUID();
    const caseId = randomUUID();
    await tx.insert(memberReport).values({
      id: reportId,
      reporterUserId: input.actorUserId,
      reporterProfileId: pair.ownProfileId,
      reportedProfileId: pair.otherProfileId,
      proposalId: input.report.proposalId,
      connectionId: pair.connection.id,
      category: input.report.category,
      severity,
      description: input.report.description,
      occurredAt: input.report.occurredAt,
      contactOngoing: input.report.contactOngoing,
      currentlyUnsafe: input.report.currentlyUnsafe,
      wantsBlock: input.report.wantsBlock,
      wantsSupportContact: input.report.wantsSupportContact,
      details: input.report.details,
    });
    await tx.insert(moderationCase).values({
      id: caseId,
      reportId,
      status: "new",
      severity,
    });
    await tx.insert(moderationCaseEvent).values({
      id: randomUUID(),
      caseId,
      actorUserId: input.actorUserId,
      actorKind: "user",
      eventType: "report_submitted",
      toStatus: "new",
      memberVisible: true,
      message: "신고가 안전하게 접수되었습니다.",
      metadata: { category: input.report.category, severity },
    });
    if (input.report.wantsBlock) {
      await insertBlock(tx, {
        actorUserId: input.actorUserId,
        proposalId: input.report.proposalId,
        blockerProfileId: pair.ownProfileId,
        blockedProfileId: pair.otherProfileId,
        source: "report",
        sourceReferenceId: reportId,
      });
    }
    if (input.report.wantsSupportContact) {
      const supportId = randomUUID();
      await tx.insert(supportRequest).values({
        id: supportId,
        userId: input.actorUserId,
        category: "report_and_safety",
        subject: "안전 신고 후 지원 요청",
      });
      await tx.insert(supportMessage).values({
        id: randomUUID(),
        requestId: supportId,
        authorUserId: input.actorUserId,
        authorRole: "member",
        kind: "member_message",
        body: "제출한 안전 신고와 관련해 지원팀의 안내를 받고 싶습니다.",
      });
    }
    if (severity === "urgent") {
      const staff = await tx
        .select({ id: user.id })
        .from(user)
        .where(
          and(
            inArray(user.role, ["operator", "admin"]),
            eq(user.accountStatus, "active"),
          ),
        );
      for (const staffMember of staff) {
        await addNotification(tx, {
          userId: staffMember.id,
          type: "urgent_safety_internal",
          title: "긴급 안전 신고가 접수되었습니다",
          body: "운영 안전 대기열에서 즉시 우선 확인해주세요.",
          dedupeKey: `safety:${caseId}:urgent:${staffMember.id}`,
        });
      }
    }
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      actorKind: "user",
      action: "report.submitted",
      targetType: "report",
      targetId: reportId,
      metadata: {
        proposalId: input.report.proposalId,
        caseId,
        category: input.report.category,
        severity,
        blocked: input.report.wantsBlock,
      },
    });
    return { reportId, caseId, severity };
  });
}

export async function listOwnReports(actorUserId: string) {
  return db
    .select({
      id: memberReport.id,
      proposalId: memberReport.proposalId,
      category: memberReport.category,
      severity: memberReport.severity,
      createdAt: memberReport.createdAt,
      caseStatus: moderationCase.status,
    })
    .from(memberReport)
    .innerJoin(moderationCase, eq(moderationCase.reportId, memberReport.id))
    .where(eq(memberReport.reporterUserId, actorUserId))
    .orderBy(desc(memberReport.createdAt));
}

export async function getOwnReport(input: {
  actorUserId: string;
  reportId: string;
}) {
  const report = await db.query.memberReport.findFirst({
    where: and(
      eq(memberReport.id, input.reportId),
      eq(memberReport.reporterUserId, input.actorUserId),
    ),
  });
  if (!report) return null;
  const currentCase = await db.query.moderationCase.findFirst({
    where: eq(moderationCase.reportId, report.id),
  });
  if (!currentCase) return null;
  const [events, evidence] = await Promise.all([
    db
      .select({
        id: moderationCaseEvent.id,
        eventType: moderationCaseEvent.eventType,
        message: moderationCaseEvent.message,
        createdAt: moderationCaseEvent.createdAt,
      })
      .from(moderationCaseEvent)
      .where(
        and(
          eq(moderationCaseEvent.caseId, currentCase.id),
          eq(moderationCaseEvent.memberVisible, true),
        ),
      )
      .orderBy(asc(moderationCaseEvent.createdAt)),
    db
      .select({
        id: reportEvidence.id,
        contentType: reportEvidence.contentType,
        byteSize: reportEvidence.byteSize,
        scanStatus: reportEvidence.scanStatus,
        sanitized: reportEvidence.sanitized,
        createdAt: reportEvidence.createdAt,
      })
      .from(reportEvidence)
      .where(eq(reportEvidence.reportId, report.id))
      .orderBy(asc(reportEvidence.createdAt)),
  ]);
  return {
    report,
    case: {
      id: currentCase.id,
      status: currentCase.status,
      createdAt: currentCase.createdAt,
      updatedAt: currentCase.updatedAt,
    },
    events,
    evidence,
  };
}

export async function listModerationCases(input: {
  actorUserId: string;
  actorRole: AppRole;
}) {
  if (!isStaffRole(input.actorRole)) throw new Error("STAFF_REQUIRED");
  return db
    .select({
      case: moderationCase,
      report: {
        id: memberReport.id,
        category: memberReport.category,
        severity: memberReport.severity,
        currentlyUnsafe: memberReport.currentlyUnsafe,
        createdAt: memberReport.createdAt,
      },
    })
    .from(moderationCase)
    .innerJoin(memberReport, eq(memberReport.id, moderationCase.reportId))
    .where(
      input.actorRole === "admin"
        ? undefined
        : or(
            sql`${moderationCase.assignedToUserId} is null`,
            eq(moderationCase.assignedToUserId, input.actorUserId),
          ),
    )
    .orderBy(
      sql`case ${moderationCase.severity} when 'urgent' then 0 when 'high' then 1 when 'medium' then 2 else 3 end`,
      asc(moderationCase.createdAt),
    );
}

export async function getModerationCaseForStaff(input: {
  actorUserId: string;
  actorRole: AppRole;
  caseId: string;
}) {
  if (!isStaffRole(input.actorRole)) throw new Error("STAFF_REQUIRED");
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from moderation_case where id = ${input.caseId} for update`,
    );
    const current = await tx.query.moderationCase.findFirst({
      where: eq(moderationCase.id, input.caseId),
    });
    if (
      !current ||
      (input.actorRole !== "admin" &&
        current.assignedToUserId &&
        current.assignedToUserId !== input.actorUserId)
    ) {
      throw new Error("MODERATION_CASE_NOT_FOUND");
    }
    if (!current.firstViewedAt) {
      const now = new Date();
      await tx
        .update(moderationCase)
        .set({
          firstViewedAt: now,
          assignedToUserId: current.assignedToUserId ?? input.actorUserId,
          assignedAt: current.assignedAt ?? now,
        })
        .where(eq(moderationCase.id, current.id));
      await tx.insert(moderationCaseEvent).values({
        id: randomUUID(),
        caseId: current.id,
        actorUserId: input.actorUserId,
        actorKind: "user",
        eventType: "first_staff_view",
        metadata: { role: input.actorRole },
      });
      await writeAudit(tx, {
        actorUserId: input.actorUserId,
        actorKind: "user",
        action: "moderation_case.first_viewed",
        targetType: "moderation_case",
        targetId: current.id,
        metadata: { role: input.actorRole },
      });
    }
    const [report, events, evidence, sanctions, reportedProfile] = await Promise.all([
      tx.query.memberReport.findFirst({
        where: eq(memberReport.id, current.reportId),
      }),
      tx
        .select()
        .from(moderationCaseEvent)
        .where(eq(moderationCaseEvent.caseId, current.id))
        .orderBy(asc(moderationCaseEvent.createdAt)),
      tx
        .select({
          id: reportEvidence.id,
          contentType: reportEvidence.contentType,
          byteSize: reportEvidence.byteSize,
          scanStatus: reportEvidence.scanStatus,
          sanitized: reportEvidence.sanitized,
          createdAt: reportEvidence.createdAt,
        })
        .from(reportEvidence)
        .where(eq(reportEvidence.reportId, current.reportId))
        .orderBy(asc(reportEvidence.createdAt)),
      tx
        .select()
        .from(memberSanction)
        .where(eq(memberSanction.caseId, current.id))
        .orderBy(desc(memberSanction.createdAt)),
      tx
        .select({ id: memberProfile.id, userId: memberProfile.userId })
        .from(memberProfile)
        .innerJoin(
          memberReport,
          eq(memberReport.reportedProfileId, memberProfile.id),
        )
        .where(eq(memberReport.id, current.reportId))
        .limit(1)
        .then((rows) => rows[0] ?? null),
    ]);
    return {
      case: {
        ...current,
        firstViewedAt: current.firstViewedAt ?? new Date(),
      },
      report: report
        ? {
            ...report,
            reportedUserId: reportedProfile?.userId ?? null,
          }
        : null,
      events,
      evidence,
      sanctions,
    };
  });
}

export async function transitionModerationCaseAsStaff(input: {
  actorUserId: string;
  actorRole: AppRole;
  caseId: string;
  toStatus: ModerationCaseStatus;
  note: string;
  assignToUserId?: string;
}) {
  if (!isStaffRole(input.actorRole)) throw new Error("STAFF_REQUIRED");
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from moderation_case where id = ${input.caseId} for update`,
    );
    const current = await tx.query.moderationCase.findFirst({
      where: eq(moderationCase.id, input.caseId),
    });
    if (
      !current ||
      (input.actorRole !== "admin" &&
        current.assignedToUserId &&
        current.assignedToUserId !== input.actorUserId)
    ) {
      throw new Error("MODERATION_CASE_NOT_FOUND");
    }
    if (
      current.severity === "urgent" &&
      input.toStatus === "resolved" &&
      input.actorRole !== "admin"
    ) {
      throw new Error("ADMIN_REQUIRED_FOR_URGENT_RESOLUTION");
    }
    const next = transitionModerationCase(
      current.status as ModerationCaseStatus,
      input.toStatus,
    );
    const assignedTo =
      input.actorRole === "admin" && input.assignToUserId
        ? input.assignToUserId
        : current.assignedToUserId ?? input.actorUserId;
    if (input.assignToUserId) {
      const assignee = await tx.query.user.findFirst({
        where: and(
          eq(user.id, input.assignToUserId),
          inArray(user.role, ["operator", "admin"]),
          eq(user.accountStatus, "active"),
        ),
      });
      if (!assignee) throw new Error("STAFF_ASSIGNEE_NOT_FOUND");
    }
    const now = new Date();
    await tx
      .update(moderationCase)
      .set({
        status: next,
        assignedToUserId: assignedTo,
        assignedAt: current.assignedAt ?? now,
        resolvedAt: ["resolved", "dismissed"].includes(next) ? now : null,
        resolution: ["resolved", "dismissed"].includes(next)
          ? input.note
          : current.resolution,
      })
      .where(eq(moderationCase.id, current.id));
    await tx.insert(moderationCaseEvent).values({
      id: randomUUID(),
      caseId: current.id,
      actorUserId: input.actorUserId,
      actorKind: "user",
      eventType: "status_changed",
      fromStatus: current.status,
      toStatus: next,
      message: input.note,
      metadata: { assignedToUserId: assignedTo },
    });
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      actorKind: "user",
      action: "moderation_case.transitioned",
      targetType: "moderation_case",
      targetId: current.id,
      metadata: { fromStatus: current.status, toStatus: next },
    });
  });
}

export async function addModerationCaseNote(input: {
  actorUserId: string;
  actorRole: AppRole;
  caseId: string;
  note: string;
  memberVisible: boolean;
}) {
  if (!isStaffRole(input.actorRole)) throw new Error("STAFF_REQUIRED");
  return db.transaction(async (tx) => {
    const current = await tx.query.moderationCase.findFirst({
      where: eq(moderationCase.id, input.caseId),
    });
    if (
      !current ||
      (input.actorRole !== "admin" &&
        current.assignedToUserId !== input.actorUserId)
    ) {
      throw new Error("MODERATION_CASE_NOT_FOUND");
    }
    const report = await tx.query.memberReport.findFirst({
      where: eq(memberReport.id, current.reportId),
    });
    if (!report) throw new Error("REPORT_NOT_FOUND");
    const eventId = randomUUID();
    await tx.insert(moderationCaseEvent).values({
      id: eventId,
      caseId: current.id,
      actorUserId: input.actorUserId,
      actorKind: "user",
      eventType: input.memberVisible
        ? "information_requested"
        : "internal_note",
      memberVisible: input.memberVisible,
      message: input.note,
    });
    if (input.memberVisible) {
      await addNotification(tx, {
        userId: report.reporterUserId,
        proposalId: report.proposalId,
        type: "report_information_requested",
        title: "신고 확인을 위해 추가 정보가 필요해요",
        body: "앱의 신고 상태에서 요청 내용을 확인해주세요. 민감한 정보는 필요한 범위에서만 작성해주세요.",
        dedupeKey: `safety:${current.id}:information:${eventId}`,
      });
    }
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      actorKind: "user",
      action: input.memberVisible
        ? "moderation_case.information_requested"
        : "moderation_case.note_added",
      targetType: "moderation_case",
      targetId: current.id,
      metadata: { eventId, memberVisible: input.memberVisible },
    });
  });
}

export async function uploadReportEvidence(input: {
  actorUserId: string;
  reportId: string;
  bytes: Uint8Array;
  declaredContentType: string;
}) {
  const env = getServerEnv();
  const report = await db.query.memberReport.findFirst({
    where: and(
      eq(memberReport.id, input.reportId),
      eq(memberReport.reporterUserId, input.actorUserId),
    ),
  });
  if (!report) throw new Error("REPORT_NOT_FOUND");
  const existing = await db
    .select({
      count: sql<number>`count(*)::int`,
      total: sql<number>`coalesce(sum(${reportEvidence.byteSize}), 0)::int`,
    })
    .from(reportEvidence)
    .where(eq(reportEvidence.reportId, report.id));
  if ((existing[0]?.count ?? 0) >= env.EVIDENCE_MAX_FILES) {
    throw new Error("EVIDENCE_FILE_COUNT_EXCEEDED");
  }
  if (
    (existing[0]?.total ?? 0) + input.bytes.byteLength >
    env.EVIDENCE_MAX_TOTAL_BYTES
  ) {
    throw new Error("EVIDENCE_TOTAL_SIZE_EXCEEDED");
  }
  const prepared = prepareEvidence({
    bytes: input.bytes,
    declaredContentType: input.declaredContentType,
    maxBytes: env.EVIDENCE_MAX_FILE_BYTES,
  });
  const scanner = createMalwareScanner();
  const scanResult = await scanner.scan(
    prepared.bytes,
    prepared.contentType as EvidenceContentType,
  );
  if (scanResult !== "clean") throw new Error("EVIDENCE_REJECTED");
  const storage = createPrivatePhotoStorage();
  await storage.put(prepared.storageKey, {
    bytes: prepared.bytes,
    contentType: prepared.contentType,
  });
  const evidenceId = randomUUID();
  try {
    await db.transaction(async (tx) => {
      await tx.insert(reportEvidence).values({
        id: evidenceId,
        reportId: report.id,
        uploaderUserId: input.actorUserId,
        storageKey: prepared.storageKey,
        contentType: prepared.contentType,
        byteSize: prepared.bytes.byteLength,
        checksumSha256: prepared.checksumSha256,
        scanStatus:
          env.EVIDENCE_MALWARE_SCANNER === "disabled"
            ? "not_required"
            : "clean",
        sanitized: prepared.sanitized,
        processedAt: new Date(),
      });
      await writeAudit(tx, {
        actorUserId: input.actorUserId,
        actorKind: "user",
        action: "evidence.uploaded",
        targetType: "evidence",
        targetId: evidenceId,
        metadata: {
          reportId: report.id,
          contentType: prepared.contentType,
          byteSize: prepared.bytes.byteLength,
          sanitized: prepared.sanitized,
        },
      });
    });
  } catch (error) {
    await storage.delete(prepared.storageKey);
    throw error;
  }
  return evidenceId;
}

export async function getEvidenceForAuthorizedViewer(input: {
  actorUserId: string;
  actorRole: AppRole;
  evidenceId: string;
  requestMetadata: Record<string, unknown>;
}) {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select({
        evidence: reportEvidence,
        report: memberReport,
        caseId: moderationCase.id,
      })
      .from(reportEvidence)
      .innerJoin(memberReport, eq(memberReport.id, reportEvidence.reportId))
      .innerJoin(moderationCase, eq(moderationCase.reportId, memberReport.id))
      .where(eq(reportEvidence.id, input.evidenceId))
      .limit(1);
    const row = rows[0];
    const reporterAccess =
      input.actorRole === "member" &&
      row?.report.reporterUserId === input.actorUserId;
    const staffAccess = isStaffRole(input.actorRole);
    if (!row || (!reporterAccess && !staffAccess)) {
      throw new Error("EVIDENCE_NOT_FOUND");
    }
    await tx.insert(evidenceAccessLedger).values({
      id: randomUUID(),
      evidenceId: row.evidence.id,
      caseId: row.caseId,
      viewerUserId: input.actorUserId,
      viewerRole: input.actorRole,
      accessKind: reporterAccess ? "reporter_view" : "staff_view",
      requestMetadata: input.requestMetadata,
    });
    if (staffAccess) {
      await writeAudit(tx, {
        actorUserId: input.actorUserId,
        actorKind: "user",
        action: "evidence.accessed",
        targetType: "evidence",
        targetId: row.evidence.id,
        metadata: { caseId: row.caseId, role: input.actorRole },
      });
    }
    return {
      storageKey: row.evidence.storageKey,
      contentType: row.evidence.contentType,
    };
  });
}

function sanctionBlocksMatching(action: SanctionAction) {
  return [
    "matching_pause",
    "temporary_suspension",
    "permanent_ban",
    "profile_changes_required",
  ].includes(action);
}

export async function applySanctionAsAdmin(input: {
  actorUserId: string;
  actorRole: AppRole;
  targetUserId: string;
  targetProfileId: string;
  caseId?: string;
  action: SanctionAction;
  reason: string;
  expiresAt?: Date;
}) {
  if (!canApplySanction(input.actorRole, input.action)) {
    throw new Error("ADMIN_REQUIRED");
  }
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from "user" where id = ${input.targetUserId} for update`,
    );
    const target = await tx
      .select({
        user: user,
        profile: memberProfile,
      })
      .from(user)
      .innerJoin(memberProfile, eq(memberProfile.userId, user.id))
      .where(
        and(
          eq(user.id, input.targetUserId),
          eq(memberProfile.id, input.targetProfileId),
          eq(user.role, "member"),
        ),
      )
      .limit(1);
    const row = target[0];
    if (!row) throw new Error("SANCTION_TARGET_NOT_FOUND");
    if (input.caseId) {
      const relatedCase = await tx.query.moderationCase.findFirst({
        where: eq(moderationCase.id, input.caseId),
      });
      if (!relatedCase) throw new Error("MODERATION_CASE_NOT_FOUND");
    }
    const sanctionId = randomUUID();
    await tx.insert(memberSanction).values({
      id: sanctionId,
      targetUserId: row.user.id,
      targetProfileId: row.profile.id,
      caseId: input.caseId,
      action: input.action,
      reason: input.reason,
      expiresAt: input.expiresAt,
      priorAccountStatus: row.user.accountStatus,
      priorProfileStatus: row.profile.status,
      appliedByUserId: input.actorUserId,
    });
    if (sanctionBlocksMatching(input.action)) {
      await tx
        .update(memberProfile)
        .set({
          status:
            input.action === "profile_changes_required"
              ? "changes_requested"
              : "paused",
        })
        .where(eq(memberProfile.id, row.profile.id));
    }
    if (
      ["temporary_suspension", "permanent_ban"].includes(input.action)
    ) {
      await tx
        .update(user)
        .set({ accountStatus: "suspended" })
        .where(eq(user.id, row.user.id));
      await tx.delete(session).where(eq(session.userId, row.user.id));
    }
    if (input.action === "matching_pause") {
      await tx.insert(matchingPause).values({
        id: randomUUID(),
        profileId: row.profile.id,
        actorUserId: input.actorUserId,
        reason: input.reason,
      });
    }
    const activeProposalIds = await tx
      .select({ proposalId: introductionParticipant.proposalId })
      .from(introductionParticipant)
      .innerJoin(
        introductionProposal,
        eq(introductionProposal.id, introductionParticipant.proposalId),
      )
      .where(
        and(
          eq(introductionParticipant.memberProfileId, row.profile.id),
          inArray(introductionProposal.status, ["draft", "ready", "sent"]),
        ),
      );
    const proposalIds = activeProposalIds.map((item) => item.proposalId);
    if (sanctionBlocksMatching(input.action) && proposalIds.length > 0) {
      await tx
        .update(introductionProposal)
        .set({
          status: "cancelled",
          cancelledReason: "회원 안전 검토에 따라 진행 중인 소개를 종료했습니다.",
          closedAt: new Date(),
        })
        .where(inArray(introductionProposal.id, proposalIds));
      await tx
        .update(introductionParticipant)
        .set({ active: false })
        .where(inArray(introductionParticipant.proposalId, proposalIds));
    }
    const activeConnections = await tx
      .select({ id: introductionConnection.id })
      .from(connectionParticipant)
      .innerJoin(
        introductionConnection,
        eq(introductionConnection.id, connectionParticipant.connectionId),
      )
      .where(
        and(
          eq(connectionParticipant.memberProfileId, row.profile.id),
          inArray(introductionConnection.status, [
            "awaiting_contact_consent",
            "awaiting_payments",
            "partially_paid",
            "fully_paid",
          ]),
        ),
      );
    for (const connection of activeConnections) {
      await tx
        .update(introductionConnection)
        .set({ escalatedAt: new Date() })
        .where(eq(introductionConnection.id, connection.id));
    }
    await addNotification(tx, {
      userId: row.user.id,
      type: "account_sanction",
      title: "계정 이용 상태에 변경이 있어요",
      body: "앱에서 계정 상태와 필요한 조치를 확인해주세요. 신고자나 내부 검토 자료는 공개되지 않습니다.",
      dedupeKey: `sanction:${sanctionId}:member`,
    });
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      actorKind: "user",
      action: "sanction.applied",
      targetType: "sanction",
      targetId: sanctionId,
      metadata: {
        action: input.action,
        caseId: input.caseId ?? null,
        cancelledProposalCount: proposalIds.length,
        escalatedConnectionCount: activeConnections.length,
      },
    });
    return sanctionId;
  });
}

async function restoreSanctionSubjectIfEligible(
  tx: DatabaseTransaction,
  sanction: typeof memberSanction.$inferSelect,
) {
  const others = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(memberSanction)
    .where(
      and(
        eq(memberSanction.targetProfileId, sanction.targetProfileId),
        eq(memberSanction.status, "active"),
        ne(memberSanction.id, sanction.id),
        inArray(memberSanction.action, [
          "matching_pause",
          "temporary_suspension",
          "permanent_ban",
          "profile_changes_required",
        ]),
      ),
    );
  if ((others[0]?.count ?? 0) > 0) return;
  if (sanction.priorAccountStatus !== "deleted") {
    await tx
      .update(user)
      .set({ accountStatus: sanction.priorAccountStatus })
      .where(eq(user.id, sanction.targetUserId));
  }
  await tx
    .update(memberProfile)
    .set({ status: sanction.priorProfileStatus })
    .where(eq(memberProfile.id, sanction.targetProfileId));
  await tx
    .update(matchingPause)
    .set({ resumedAt: new Date() })
    .where(
      and(
        eq(matchingPause.profileId, sanction.targetProfileId),
        sql`${matchingPause.resumedAt} is null`,
      ),
    );
}

export async function reverseSanctionAsAdmin(input: {
  actorUserId: string;
  actorRole: AppRole;
  sanctionId: string;
  reason: string;
}) {
  if (!canReverseSanction(input.actorRole)) throw new Error("ADMIN_REQUIRED");
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from member_sanction where id = ${input.sanctionId} for update`,
    );
    const sanction = await tx.query.memberSanction.findFirst({
      where: eq(memberSanction.id, input.sanctionId),
    });
    if (!sanction) throw new Error("SANCTION_NOT_FOUND");
    const next = reverseSanction(sanction.status as "active" | "expired" | "reversed");
    if (next === sanction.status) return;
    const now = new Date();
    await tx
      .update(memberSanction)
      .set({
        status: next,
        reversedAt: now,
        reversedByUserId: input.actorUserId,
        reversalReason: input.reason,
      })
      .where(eq(memberSanction.id, sanction.id));
    await restoreSanctionSubjectIfEligible(tx, sanction);
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      actorKind: "user",
      action: "sanction.reversed",
      targetType: "sanction",
      targetId: sanction.id,
      metadata: { priorAction: sanction.action },
    });
  });
}

export async function expireDueSanctions(now = new Date()) {
  const due = await db
    .select({ id: memberSanction.id })
    .from(memberSanction)
    .where(
      and(
        eq(memberSanction.status, "active"),
        isNotNull(memberSanction.expiresAt),
        lte(memberSanction.expiresAt, now),
      ),
    )
    .orderBy(asc(memberSanction.expiresAt));
  let expired = 0;
  for (const item of due) {
    const changed = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select id from member_sanction where id = ${item.id} for update`,
      );
      const sanction = await tx.query.memberSanction.findFirst({
        where: eq(memberSanction.id, item.id),
      });
      if (!sanction || sanction.status !== "active") return false;
      const next = expireSanction(sanction.status);
      await tx
        .update(memberSanction)
        .set({ status: next })
        .where(eq(memberSanction.id, sanction.id));
      await restoreSanctionSubjectIfEligible(tx, sanction);
      await addNotification(tx, {
        userId: sanction.targetUserId,
        type: "account_sanction",
        title: "임시 이용 제한 기간이 종료되었어요",
        body: "앱에서 현재 계정과 매칭 상태를 확인해주세요.",
        dedupeKey: `sanction:${sanction.id}:expired`,
      });
      await writeAudit(tx, {
        actorUserId: null,
        actorKind: "system",
        action: "sanction.expired",
        targetType: "sanction",
        targetId: sanction.id,
        metadata: { action: sanction.action },
      });
      return true;
    });
    if (changed) expired += 1;
  }
  return expired;
}

export async function listSanctionsForStaff(actorRole: AppRole) {
  if (!isStaffRole(actorRole)) throw new Error("STAFF_REQUIRED");
  return db
    .select()
    .from(memberSanction)
    .orderBy(desc(memberSanction.createdAt))
    .limit(300);
}

export async function listBlockedPairsForStaff(actorRole: AppRole) {
  if (!isStaffRole(actorRole)) throw new Error("STAFF_REQUIRED");
  const rows = await db
    .select({
      firstProfileId: sql<string>`least(${memberBlock.blockerProfileId}, ${memberBlock.blockedProfileId})`,
      secondProfileId: sql<string>`greatest(${memberBlock.blockerProfileId}, ${memberBlock.blockedProfileId})`,
      proposalId: memberBlock.proposalId,
      source: memberBlock.source,
      createdAt: memberBlock.createdAt,
    })
    .from(memberBlock)
    .orderBy(desc(memberBlock.createdAt))
    .limit(300);
  return rows.map((row) => ({
    pairKey: `${row.firstProfileId}:${row.secondProfileId}`,
    proposalId: row.proposalId,
    createdAt: row.createdAt,
    ...(actorRole === "admin" ? { source: row.source } : {}),
  }));
}

export async function queueSanctionExpirySweep(runAfter = new Date()) {
  await db
    .insert(operationalJob)
    .values({
      id: randomUUID(),
      type: "sanction_expiration",
      dedupeKey: `sanction-expiration:${runAfter.toISOString().slice(0, 13)}`,
      payload: {},
      runAfter,
    })
    .onConflictDoNothing();
}
