import "server-only";

import { randomUUID } from "node:crypto";

import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";

import { currentDateInKorea, ageOnDate } from "@/features/auth/validation";
import { ensureConnectionForMutualProposal } from "@/features/connection/repository";
import { db } from "@/db/client";
import { getProductConfig } from "@/config/product";
import {
  adminNote,
  auditEvent,
  candidateExclusion,
  introductionParticipant,
  introductionProposal,
  introductionSnapshot,
  introductionSnapshotPhoto,
  memberBlock,
  memberProfile,
  memberSanction,
  notification,
  notificationOutbox,
  profilePhoto,
  profileRevision,
  profileRevisionPhoto,
  profileSection,
  user,
} from "@/db/schema";
import type { AppRole } from "@/features/auth/guard";
import { isStaffRole } from "@/features/profile/policy";
import {
  profileSectionSchemas,
  type ProfileSectionPayloads,
} from "@/features/profile/validation";

import { getMatchingConfig } from "./config";
import { evaluatePairEligibility } from "./eligibility";
import { calculateCompatibility } from "./scoring";
import { buildLimitedSnapshot } from "./snapshot";
import {
  applyParticipantResponse,
  cancelProposal,
  expireProposal,
  markReady,
  markSent,
  type ProposalStatus,
} from "./state-machine";
import type {
  CompatibilityResult,
  MatchingProfile,
  PairContext,
} from "./types";
import {
  createDraftProposalSchema,
  createMemberFacingReasonSchema,
} from "./validation";

type DatabaseTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type DatabaseExecutor = typeof db | DatabaseTransaction;

function canonicalPairKey(profileAId: string, profileBId: string): string {
  return [profileAId, profileBId].sort().join(":");
}

function parseSections(
  rows: Array<{ section: string; payload: Record<string, unknown> }>,
): ProfileSectionPayloads {
  const byName = Object.fromEntries(
    rows.map((row) => [row.section, row.payload]),
  );
  return {
    basic: profileSectionSchemas.basic.parse(byName.basic),
    lifestyle: profileSectionSchemas.lifestyle.parse(byName.lifestyle),
    personality: profileSectionSchemas.personality.parse(byName.personality),
    relationship: profileSectionSchemas.relationship.parse(byName.relationship),
    preferences: profileSectionSchemas.preferences.parse(byName.preferences),
    introduction: profileSectionSchemas.introduction.parse(byName.introduction),
  };
}

export async function loadMatchingProfile(
  executor: DatabaseExecutor,
  profileId: string,
): Promise<MatchingProfile> {
  const [row] = await executor
    .select({
      profile: memberProfile,
      member: {
        id: user.id,
        name: user.name,
        affiliation: user.affiliation,
        occupation: user.occupation,
        accountStatus: user.accountStatus,
        phoneNumberVerified: user.phoneNumberVerified,
        birthDate: user.birthDate,
        gender: user.gender,
        desiredGender: user.desiredGender,
        role: user.role,
      },
    })
    .from(memberProfile)
    .innerJoin(user, eq(user.id, memberProfile.userId))
    .where(eq(memberProfile.id, profileId))
    .limit(1);
  if (!row) throw new Error("MATCHING_PROFILE_NOT_FOUND");

  const revision = await executor.query.profileRevision.findFirst({
    where: and(
      eq(profileRevision.profileId, row.profile.id),
      eq(profileRevision.revisionNumber, row.profile.activeRevisionNumber),
    ),
  });
  if (!revision || revision.state !== "submitted") {
    throw new Error("APPROVED_REVISION_NOT_FOUND");
  }
  const [sections, photoRows, activeRows, activeSanctions] = await Promise.all([
    executor
      .select({
        section: profileSection.section,
        payload: profileSection.payload,
      })
      .from(profileSection)
      .where(eq(profileSection.revisionId, revision.id)),
    executor
      .select({ photoId: profileRevisionPhoto.photoId })
      .from(profileRevisionPhoto)
      .where(eq(profileRevisionPhoto.revisionId, revision.id))
      .orderBy(asc(profileRevisionPhoto.position)),
    executor
      .select({ proposalId: introductionParticipant.proposalId })
      .from(introductionParticipant)
      .where(
        and(
          eq(introductionParticipant.memberProfileId, profileId),
          eq(introductionParticipant.active, true),
        ),
      )
      .limit(1),
    executor
      .select({ id: memberSanction.id })
      .from(memberSanction)
      .where(
        and(
          eq(memberSanction.targetProfileId, profileId),
          eq(memberSanction.status, "active"),
          inArray(memberSanction.action, [
            "matching_pause",
            "temporary_suspension",
            "permanent_ban",
            "profile_changes_required",
          ]),
        ),
      )
      .limit(1),
  ]);

  return {
    userId: row.member.id,
    legalName: row.member.name,
    affiliation: row.member.affiliation,
    occupation: row.member.occupation,
    profileId: row.profile.id,
    revisionId: revision.id,
    role: row.member.role as AppRole,
    accountStatus: row.member.accountStatus as MatchingProfile["accountStatus"],
    phoneNumberVerified: row.member.phoneNumberVerified,
    profileStatus: row.profile.status as MatchingProfile["profileStatus"],
    birthDate: row.member.birthDate,
    gender: row.member.gender as MatchingProfile["gender"],
    desiredGender: row.member.desiredGender as MatchingProfile["desiredGender"],
    approvedAt: row.profile.approvedAt,
    hasActiveProposal: activeRows.length > 0,
    hasActiveSanction: activeSanctions.length > 0,
    sections: parseSections(sections),
    photoIds: photoRows.map((photo) => photo.photoId),
  };
}

async function getPairContext(
  executor: DatabaseExecutor,
  profileAId: string,
  profileBId: string,
  repeatOverride: boolean,
): Promise<PairContext> {
  const pairKey = canonicalPairKey(profileAId, profileBId);
  const [blocks, previous] = await Promise.all([
    executor
      .select({ blocker: memberBlock.blockerProfileId })
      .from(memberBlock)
      .where(
        or(
          and(
            eq(memberBlock.blockerProfileId, profileAId),
            eq(memberBlock.blockedProfileId, profileBId),
          ),
          and(
            eq(memberBlock.blockerProfileId, profileBId),
            eq(memberBlock.blockedProfileId, profileAId),
          ),
        ),
      )
      .limit(1),
    executor
      .select({ id: introductionProposal.id })
      .from(introductionProposal)
      .where(
        and(
          eq(introductionProposal.pairKey, pairKey),
          isNotNull(introductionProposal.sentAt),
        ),
      )
      .limit(1),
  ]);
  return {
    blocked: blocks.length > 0,
    previouslyIntroduced: previous.length > 0,
    repeatOverride,
  };
}

export type CandidateFilters = {
  query?: string | undefined;
  minAge?: number | undefined;
  maxAge?: number | undefined;
  gender?: MatchingProfile["gender"] | undefined;
  region?: string | undefined;
  affiliation?: string | undefined;
  occupation?: string | undefined;
  smoking?: MatchingProfile["sections"]["basic"]["smoking"] | undefined;
  drinking?: MatchingProfile["sections"]["basic"]["drinking"] | undefined;
  religion?: string | undefined;
  relationshipGoal?:
    | MatchingProfile["sections"]["basic"]["relationshipGoal"]
    | undefined;
};

export async function listCandidatePool(filters: CandidateFilters) {
  const rows = await db
    .select({ id: memberProfile.id })
    .from(memberProfile)
    .innerJoin(user, eq(user.id, memberProfile.userId))
    .where(
      and(
        eq(memberProfile.status, "approved"),
        eq(user.accountStatus, "active"),
        eq(user.phoneNumberVerified, true),
        eq(user.role, "member"),
      ),
    )
    .orderBy(asc(memberProfile.approvedAt))
    .limit(300);

  const profiles: MatchingProfile[] = [];
  for (const row of rows) {
    const profile = await loadMatchingProfile(db, row.id);
    if (profile.hasActiveSanction) continue;
    const age = ageOnDate(profile.birthDate, currentDateInKorea());
    const query = filters.query?.toLowerCase();
    if (
      query &&
      !`${profile.legalName} ${profile.affiliation} ${profile.occupation}`
        .toLowerCase()
        .includes(query)
    ) {
      continue;
    }
    if (filters.minAge !== undefined && age < filters.minAge) continue;
    if (filters.maxAge !== undefined && age > filters.maxAge) continue;
    if (filters.gender && profile.gender !== filters.gender) continue;
    if (
      filters.region &&
      !profile.sections.basic.region.includes(filters.region)
    ) {
      continue;
    }
    if (
      filters.affiliation &&
      !profile.affiliation.includes(filters.affiliation)
    ) {
      continue;
    }
    if (
      filters.occupation &&
      !`${profile.occupation} ${profile.sections.basic.field}`.includes(
        filters.occupation,
      )
    ) {
      continue;
    }
    if (
      filters.smoking &&
      profile.sections.basic.smoking !== filters.smoking
    ) {
      continue;
    }
    if (
      filters.drinking &&
      profile.sections.basic.drinking !== filters.drinking
    ) {
      continue;
    }
    if (
      filters.religion &&
      !profile.sections.basic.religion.includes(filters.religion)
    ) {
      continue;
    }
    if (
      filters.relationshipGoal &&
      profile.sections.basic.relationshipGoal !== filters.relationshipGoal
    ) {
      continue;
    }
    profiles.push(profile);
  }
  return profiles;
}

export async function listEligibleCandidates(baseProfileId: string) {
  const base = await loadMatchingProfile(db, baseProfileId);
  const pool = await listCandidatePool({});
  const results: Array<{
    candidate: MatchingProfile;
    compatibility: CompatibilityResult;
    waitingDays: number;
    previousProposalCount: number;
  }> = [];
  for (const candidate of pool) {
    if (candidate.profileId === base.profileId) continue;
    const [context, exclusion, proposalHistory] = await Promise.all([
      getPairContext(db, base.profileId, candidate.profileId, false),
      db
        .select({ id: candidateExclusion.id })
        .from(candidateExclusion)
        .where(
          and(
            eq(candidateExclusion.baseProfileId, base.profileId),
            eq(candidateExclusion.candidateProfileId, candidate.profileId),
          ),
        )
        .limit(1),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(introductionProposal)
        .where(
          or(
            eq(introductionProposal.memberAProfileId, candidate.profileId),
            eq(introductionProposal.memberBProfileId, candidate.profileId),
          ),
        ),
    ]);
    if (exclusion.length > 0) continue;
    const compatibility = calculateCompatibility(base, candidate, context);
    if (!compatibility.eligible) continue;
    if (
      compatibility.mutualMinimum <
      getProductConfig().matching.candidateMinimumScore
    ) {
      continue;
    }
    results.push({
      candidate,
      compatibility,
      waitingDays: candidate.approvedAt
        ? Math.max(
            0,
            Math.floor(
              (Date.now() - candidate.approvedAt.getTime()) / 86_400_000,
            ),
          )
        : 0,
      previousProposalCount: proposalHistory[0]?.count ?? 0,
    });
  }
  return results.sort(
    (a, b) =>
      b.compatibility.mutualMinimum - a.compatibility.mutualMinimum ||
      b.waitingDays - a.waitingDays,
  );
}

export async function getCandidateComparison(
  memberAProfileId: string,
  memberBProfileId: string,
) {
  const [a, b, context, notesA, notesB, history] = await Promise.all([
    loadMatchingProfile(db, memberAProfileId),
    loadMatchingProfile(db, memberBProfileId),
    getPairContext(db, memberAProfileId, memberBProfileId, false),
    db
      .select()
      .from(adminNote)
      .where(eq(adminNote.profileId, memberAProfileId))
      .orderBy(desc(adminNote.createdAt)),
    db
      .select()
      .from(adminNote)
      .where(eq(adminNote.profileId, memberBProfileId))
      .orderBy(desc(adminNote.createdAt)),
    db
      .select()
      .from(introductionProposal)
      .where(
        eq(
          introductionProposal.pairKey,
          canonicalPairKey(memberAProfileId, memberBProfileId),
        ),
      )
      .orderBy(desc(introductionProposal.createdAt)),
  ]);
  return {
    a,
    b,
    compatibility: calculateCompatibility(a, b, context),
    notesA,
    notesB,
    history,
  };
}

async function createInAppNotification(
  tx: DatabaseTransaction,
  input: {
    userId: string;
    proposalId?: string;
    type:
      | "introduction_new"
      | "introduction_expiring"
      | "introduction_mutual"
      | "introduction_closed"
      | "profile_changes_requested";
    title: string;
    body: string;
    dedupeKey: string;
  },
): Promise<void> {
  const externalEnabled =
    getMatchingConfig().PROPOSAL_EXTERNAL_NOTIFICATIONS_ENABLED &&
    getMatchingConfig().EXTERNAL_NOTIFICATIONS_ENABLED;
  await tx
    .insert(notification)
    .values({
      id: randomUUID(),
      userId: input.userId,
      proposalId: input.proposalId ?? null,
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
      proposalId: input.proposalId ?? null,
      eventType: input.type,
      dedupeKey: input.dedupeKey,
      payload: input.proposalId ? { proposalId: input.proposalId } : {},
      status: externalEnabled ? "pending" : "disabled",
      processedAt: null,
    })
    .onConflictDoNothing({ target: notificationOutbox.dedupeKey });
}

async function notifyProposalParticipants(
  tx: DatabaseTransaction,
  input: {
    proposalId: string;
    type:
      | "introduction_expiring"
      | "introduction_mutual"
      | "introduction_closed";
    title: string;
    body: string;
    event: string;
  },
): Promise<void> {
  const owners = await tx
    .select({ userId: memberProfile.userId })
    .from(introductionParticipant)
    .innerJoin(
      memberProfile,
      eq(memberProfile.id, introductionParticipant.memberProfileId),
    )
    .where(eq(introductionParticipant.proposalId, input.proposalId));
  for (const owner of owners) {
    await createInAppNotification(tx, {
      userId: owner.userId,
      proposalId: input.proposalId,
      type: input.type,
      title: input.title,
      body: input.body,
      dedupeKey: `proposal:${input.proposalId}:${input.event}:${owner.userId}`,
    });
  }
}

export async function createDraftProposal(input: {
  actorUserId: string;
  actorRole: AppRole;
  memberAProfileId: string;
  memberBProfileId: string;
  internalRationale: string;
  memberAReason: string;
  memberBReason: string;
  internalNotes: string;
  repeatOverrideReason: string;
}): Promise<string> {
  if (!isStaffRole(input.actorRole)) throw new Error("ADMIN_FORBIDDEN");
  const product = getProductConfig();
  const parsed = createDraftProposalSchema(
    product.introduction.minimumMemberReasonLength,
  ).parse(input);
  const repeatOverride =
    input.actorRole === "admin" && parsed.repeatOverrideReason.length >= 10;
  const [a, b, context] = await Promise.all([
    loadMatchingProfile(db, parsed.memberAProfileId),
    loadMatchingProfile(db, parsed.memberBProfileId),
    getPairContext(
      db,
      parsed.memberAProfileId,
      parsed.memberBProfileId,
      repeatOverride,
    ),
  ]);
  const compatibility = calculateCompatibility(
    repeatOverride ? { ...a, hasActiveProposal: false } : a,
    repeatOverride ? { ...b, hasActiveProposal: false } : b,
    context,
  );
  if (!compatibility.eligible) {
    throw new Error(
      `PAIR_NOT_ELIGIBLE:${compatibility.eligibilityReasons.join(",")}`,
    );
  }
  if (context.previouslyIntroduced && !repeatOverride) {
    throw new Error("REPEAT_INTRODUCTION_FORBIDDEN");
  }

  const proposalId = randomUUID();
  const expiresAt = new Date(
    Date.now() + getMatchingConfig().PROPOSAL_EXPIRY_HOURS * 3_600_000,
  );
  await db.transaction(async (tx) => {
    await tx.insert(introductionProposal).values({
      id: proposalId,
      pairKey: canonicalPairKey(a.profileId, b.profileId),
      memberAProfileId: a.profileId,
      memberBProfileId: b.profileId,
      memberARevisionId: a.revisionId,
      memberBRevisionId: b.revisionId,
      createdByUserId: input.actorUserId,
      internalRationale: parsed.internalRationale,
      memberAReason: parsed.memberAReason,
      memberBReason: parsed.memberBReason,
      compatibility,
      internalNotes: parsed.internalNotes,
      repeatOverrideReason: repeatOverride
        ? parsed.repeatOverrideReason
        : null,
      expiresAt,
    });
    await tx.insert(introductionParticipant).values([
      {
        proposalId,
        memberProfileId: a.profileId,
        side: "a",
      },
      {
        proposalId,
        memberProfileId: b.profileId,
        side: "b",
      },
    ]);
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      action: "proposal.create_draft",
      targetType: "proposal",
      targetId: proposalId,
      metadata: {
        pairKey: canonicalPairKey(a.profileId, b.profileId),
        repeatOverride,
      },
    });
  });
  return proposalId;
}

export async function updateDraftProposal(input: {
  actorUserId: string;
  actorRole: AppRole;
  proposalId: string;
  internalRationale: string;
  memberAReason: string;
  memberBReason: string;
  internalNotes: string;
}): Promise<void> {
  if (!isStaffRole(input.actorRole)) throw new Error("ADMIN_FORBIDDEN");
  const reasonSchema = createMemberFacingReasonSchema(
    getProductConfig().introduction.minimumMemberReasonLength,
  );
  reasonSchema.parse(input.memberAReason);
  reasonSchema.parse(input.memberBReason);
  await db.transaction(async (tx) => {
    const proposal = await tx.query.introductionProposal.findFirst({
      where: eq(introductionProposal.id, input.proposalId),
    });
    if (!proposal || proposal.status !== "draft") {
      throw new Error("PROPOSAL_NOT_EDITABLE");
    }
    await tx
      .update(introductionProposal)
      .set({
        internalRationale: input.internalRationale.trim(),
        memberAReason: input.memberAReason.trim(),
        memberBReason: input.memberBReason.trim(),
        internalNotes: input.internalNotes.trim(),
      })
      .where(eq(introductionProposal.id, proposal.id));
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      action: "proposal.update_draft",
      targetType: "proposal",
      targetId: proposal.id,
      metadata: { contentChanged: true },
    });
  });
}

export async function setProposalReady(input: {
  actorUserId: string;
  actorRole: AppRole;
  proposalId: string;
}): Promise<void> {
  if (!isStaffRole(input.actorRole)) throw new Error("ADMIN_FORBIDDEN");
  await db.transaction(async (tx) => {
    const proposal = await tx.query.introductionProposal.findFirst({
      where: eq(introductionProposal.id, input.proposalId),
    });
    if (!proposal) throw new Error("PROPOSAL_NOT_FOUND");
    const reasonSchema = createMemberFacingReasonSchema(
      getProductConfig().introduction.minimumMemberReasonLength,
    );
    reasonSchema.parse(proposal.memberAReason);
    reasonSchema.parse(proposal.memberBReason);
    const status = markReady(proposal.status as ProposalStatus);
    await tx
      .update(introductionProposal)
      .set({ status, readyAt: new Date() })
      .where(eq(introductionProposal.id, proposal.id));
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      action: "proposal.ready",
      targetType: "proposal",
      targetId: proposal.id,
      metadata: { fromStatus: proposal.status, toStatus: status },
    });
  });
}

export async function sendProposal(input: {
  actorUserId: string;
  actorRole: AppRole;
  proposalId: string;
}): Promise<void> {
  if (!isStaffRole(input.actorRole)) throw new Error("ADMIN_FORBIDDEN");
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from introduction_proposal where id = ${input.proposalId} for update`,
    );
    const proposal = await tx.query.introductionProposal.findFirst({
      where: eq(introductionProposal.id, input.proposalId),
    });
    if (!proposal) throw new Error("PROPOSAL_NOT_FOUND");
    const status = markSent(proposal.status as ProposalStatus);
    await tx.execute(
      sql`select id from member_profile where id in (${proposal.memberAProfileId}, ${proposal.memberBProfileId}) order by id for update`,
    );
    const [a, b, context] = await Promise.all([
      loadMatchingProfile(tx, proposal.memberAProfileId),
      loadMatchingProfile(tx, proposal.memberBProfileId),
      getPairContext(
        tx,
        proposal.memberAProfileId,
        proposal.memberBProfileId,
        Boolean(proposal.repeatOverrideReason),
      ),
    ]);
    const hasAdminOverride =
      input.actorRole === "admin" &&
      (proposal.repeatOverrideReason?.trim().length ?? 0) >= 10;
    const eligibility = evaluatePairEligibility(
      hasAdminOverride ? { ...a, hasActiveProposal: false } : a,
      hasAdminOverride ? { ...b, hasActiveProposal: false } : b,
      context,
    );
    if (!eligibility.eligible) {
      throw new Error(`PAIR_NOT_ELIGIBLE:${eligibility.reasons.join(",")}`);
    }
    const proposalPhotoCount =
      getProductConfig().introduction.photoCount;
    if (
      a.photoIds.length < proposalPhotoCount ||
      b.photoIds.length < proposalPhotoCount
    ) {
      throw new Error("PROPOSAL_PHOTOS_INCOMPLETE");
    }

    const ageA = ageOnDate(a.birthDate, currentDateInKorea());
    const ageB = ageOnDate(b.birthDate, currentDateInKorea());
    const display = getProductConfig().profile.displayFields;
    const disclosure = {
      occupation: display.school || display.company,
      religion: display.religion,
      height: display.height,
      military: display.military,
    };
    const snapshotForA = buildLimitedSnapshot(b, ageB, disclosure);
    const snapshotForB = buildLimitedSnapshot(a, ageA, disclosure);
    await tx.insert(introductionSnapshot).values([
      {
        proposalId: proposal.id,
        recipientProfileId: a.profileId,
        subjectProfileId: b.profileId,
        memberFacingReason: proposal.memberAReason,
        payload: snapshotForA,
      },
      {
        proposalId: proposal.id,
        recipientProfileId: b.profileId,
        subjectProfileId: a.profileId,
        memberFacingReason: proposal.memberBReason,
        payload: snapshotForB,
      },
    ]);
    await tx.insert(introductionSnapshotPhoto).values([
      ...b.photoIds.slice(0, proposalPhotoCount).map((photoId, index) => ({
        proposalId: proposal.id,
        recipientProfileId: a.profileId,
        photoId,
        position: index + 1,
      })),
      ...a.photoIds.slice(0, proposalPhotoCount).map((photoId, index) => ({
        proposalId: proposal.id,
        recipientProfileId: b.profileId,
        photoId,
        position: index + 1,
      })),
    ]);

    const sentAt = new Date();
    const expiresAt = new Date(
      sentAt.getTime() +
        getMatchingConfig().PROPOSAL_EXPIRY_HOURS * 3_600_000,
    );
    await tx
      .update(introductionParticipant)
      .set({
        active: true,
        concurrencyOverride: hasAdminOverride,
        response: "pending",
        respondedAt: null,
      })
      .where(eq(introductionParticipant.proposalId, proposal.id));
    await tx
      .update(introductionProposal)
      .set({ status, sentAt, expiresAt })
      .where(eq(introductionProposal.id, proposal.id));
    for (const participant of [a, b]) {
      await createInAppNotification(tx, {
        userId: participant.userId,
        proposalId: proposal.id,
        type: "introduction_new",
        title: "소개해드리고 싶은 분이 있어요",
        body: "회원님께 전하고 싶은 소개 이유와 프로필이 도착했습니다.",
        dedupeKey: `proposal:${proposal.id}:sent:${participant.userId}`,
      });
    }
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      action: "proposal.sent",
      targetType: "proposal",
      targetId: proposal.id,
      metadata: {
        fromStatus: proposal.status,
        toStatus: status,
        expiresAt: expiresAt.toISOString(),
        snapshotCount: 2,
      },
    });
  });
}

export async function respondToProposal(input: {
  actorUserId: string;
  proposalId: string;
  response: "accepted" | "declined";
}): Promise<ProposalStatus> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from introduction_proposal where id = ${input.proposalId} for update`,
    );
    const proposal = await tx.query.introductionProposal.findFirst({
      where: eq(introductionProposal.id, input.proposalId),
    });
    if (!proposal) throw new Error("PROPOSAL_NOT_FOUND");
    const [actorProfile] = await tx
      .select({ id: memberProfile.id })
      .from(memberProfile)
      .where(eq(memberProfile.userId, input.actorUserId))
      .limit(1);
    if (!actorProfile) throw new Error("PROPOSAL_FORBIDDEN");
    const participants = await tx
      .select()
      .from(introductionParticipant)
      .where(eq(introductionParticipant.proposalId, proposal.id))
      .orderBy(asc(introductionParticipant.side));
    const own = participants.find(
      (participant) => participant.memberProfileId === actorProfile.id,
    );
    const other = participants.find(
      (participant) => participant.memberProfileId !== actorProfile.id,
    );
    if (!own || !other) throw new Error("PROPOSAL_FORBIDDEN");

    const now = new Date();
    if (proposal.status === "sent" && now >= proposal.expiresAt) {
      const expired = expireProposal("sent");
      await tx
        .update(introductionProposal)
        .set({ status: expired, closedAt: now })
        .where(eq(introductionProposal.id, proposal.id));
      await tx
        .update(introductionParticipant)
        .set({ active: false })
        .where(eq(introductionParticipant.proposalId, proposal.id));
      await tx.insert(auditEvent).values({
        id: randomUUID(),
        actorUserId: null,
        actorKind: "system",
        action: "proposal.expired",
        targetType: "proposal",
        targetId: proposal.id,
        metadata: { source: "response_guard" },
      });
      await notifyProposalParticipants(tx, {
        proposalId: proposal.id,
        type: "introduction_closed",
        title: "이번 소개가 종료되었어요",
        body: "더 잘 맞는 분이 발견되면 다시 알려드릴게요.",
        event: "expired",
      });
      return expired;
    }

    const plan = applyParticipantResponse({
      status: proposal.status as ProposalStatus,
      ownResponse: own.response as "pending" | "accepted" | "declined",
      otherResponse: other.response as "pending" | "accepted" | "declined",
      response: input.response,
      expiresAt: proposal.expiresAt,
      now,
    });
    await tx
      .update(introductionParticipant)
      .set({ response: plan.ownResponse, respondedAt: now })
      .where(
        and(
          eq(introductionParticipant.proposalId, proposal.id),
          eq(introductionParticipant.memberProfileId, own.memberProfileId),
        ),
      );
    await tx
      .update(introductionProposal)
      .set({
        status: plan.nextStatus,
        closedAt: plan.releaseParticipants ? now : null,
      })
      .where(eq(introductionProposal.id, proposal.id));
    if (plan.releaseParticipants) {
      await tx
        .update(introductionParticipant)
        .set({ active: false })
        .where(eq(introductionParticipant.proposalId, proposal.id));
    }
    if (
      plan.nextStatus === "mutually_accepted" ||
      plan.nextStatus === "declined"
    ) {
      const mutual = plan.nextStatus === "mutually_accepted";
      await notifyProposalParticipants(tx, {
        proposalId: proposal.id,
        type: mutual ? "introduction_mutual" : "introduction_closed",
        title: mutual
          ? "두 분 모두 소개를 원하셨어요"
          : "이번 소개는 연결되지 않았어요",
        body: mutual
          ? "결제와 연락처 연결 기능은 다음 단계에서 제공될 예정입니다."
          : "더 잘 맞는 분이 발견되면 다시 알려드릴게요.",
        event: plan.nextStatus,
      });
    }
    if (plan.nextStatus === "mutually_accepted") {
      await ensureConnectionForMutualProposal(tx, {
        proposalId: proposal.id,
        actor: { kind: "user", userId: input.actorUserId },
      });
    }
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      action: `proposal.response.${input.response}`,
      targetType: "proposal",
      targetId: proposal.id,
      metadata: {
        fromStatus: proposal.status,
        toStatus: plan.nextStatus,
        participantSide: own.side,
      },
    });
    return plan.nextStatus;
  });
}

export async function cancelProposalAsStaff(input: {
  actorUserId: string;
  actorRole: AppRole;
  proposalId: string;
  reason: string;
}): Promise<void> {
  if (!isStaffRole(input.actorRole)) throw new Error("ADMIN_FORBIDDEN");
  await db.transaction(async (tx) => {
    const proposal = await tx.query.introductionProposal.findFirst({
      where: eq(introductionProposal.id, input.proposalId),
    });
    if (!proposal) throw new Error("PROPOSAL_NOT_FOUND");
    const next = cancelProposal(
      proposal.status as ProposalStatus,
      input.reason,
    );
    await tx
      .update(introductionProposal)
      .set({
        status: next,
        cancelledReason: input.reason.trim(),
        closedAt: new Date(),
      })
      .where(eq(introductionProposal.id, proposal.id));
    await tx
      .update(introductionParticipant)
      .set({ active: false })
      .where(eq(introductionParticipant.proposalId, proposal.id));
    if (proposal.status === "sent") {
      await notifyProposalParticipants(tx, {
        proposalId: proposal.id,
        type: "introduction_closed",
        title: "이번 소개가 종료되었어요",
        body: "더 잘 맞는 분이 발견되면 다시 알려드릴게요.",
        event: "cancelled",
      });
    }
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      action: "proposal.cancelled",
      targetType: "proposal",
      targetId: proposal.id,
      metadata: { fromStatus: proposal.status, reasonProvided: true },
    });
  });
}

export async function resetProposalAsAdmin(input: {
  actorUserId: string;
  actorRole: AppRole;
  proposalId: string;
  reason: string;
}): Promise<void> {
  if (input.actorRole !== "admin") throw new Error("ADMIN_FORBIDDEN");
  if (input.reason.trim().length < 10) throw new Error("RESET_REASON_REQUIRED");
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from introduction_proposal where id = ${input.proposalId} for update`,
    );
    const proposal = await tx.query.introductionProposal.findFirst({
      where: eq(introductionProposal.id, input.proposalId),
    });
    if (
      !proposal ||
      !["declined", "expired", "cancelled"].includes(proposal.status)
    ) {
      throw new Error("PROPOSAL_RESET_INVALID");
    }
    await tx
      .update(introductionParticipant)
      .set({
        response: "pending",
        respondedAt: null,
        active: true,
        concurrencyOverride: true,
      })
      .where(eq(introductionParticipant.proposalId, proposal.id));
    await tx
      .update(introductionProposal)
      .set({
        status: "sent",
        closedAt: null,
        cancelledReason: null,
        expiresAt: new Date(
          Date.now() +
            getMatchingConfig().PROPOSAL_EXPIRY_HOURS * 3_600_000,
        ),
      })
      .where(eq(introductionProposal.id, proposal.id));
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      action: "proposal.reset.admin",
      targetType: "proposal",
      targetId: proposal.id,
      metadata: { fromStatus: proposal.status, reason: input.reason.trim() },
    });
  });
}

export async function excludeCandidate(input: {
  actorUserId: string;
  actorRole: AppRole;
  baseProfileId: string;
  candidateProfileId: string;
  note: string;
}): Promise<void> {
  if (!isStaffRole(input.actorRole)) throw new Error("ADMIN_FORBIDDEN");
  await db.transaction(async (tx) => {
    const exclusionId = randomUUID();
    await tx
      .insert(candidateExclusion)
      .values({
        id: exclusionId,
        baseProfileId: input.baseProfileId,
        candidateProfileId: input.candidateProfileId,
        actorUserId: input.actorUserId,
        note: input.note.trim(),
      })
      .onConflictDoUpdate({
        target: [
          candidateExclusion.baseProfileId,
          candidateExclusion.candidateProfileId,
        ],
        set: { note: input.note.trim(), actorUserId: input.actorUserId },
      });
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      action: "candidate.exclude",
      targetType: "candidate_exclusion",
      targetId: exclusionId,
      metadata: {
        baseProfileId: input.baseProfileId,
        candidateProfileId: input.candidateProfileId,
        hasNote: input.note.trim().length > 0,
      },
    });
  });
}

export async function listProposalsForStaff() {
  return db
    .select()
    .from(introductionProposal)
    .orderBy(desc(introductionProposal.createdAt))
    .limit(200);
}

export async function getProposalForStaff(proposalId: string) {
  const proposal = await db.query.introductionProposal.findFirst({
    where: eq(introductionProposal.id, proposalId),
    with: {
      participants: true,
      snapshots: { with: { photos: true } },
    },
  });
  if (!proposal) return null;
  const [a, b, audits] = await Promise.all([
    loadMatchingProfile(db, proposal.memberAProfileId),
    loadMatchingProfile(db, proposal.memberBProfileId),
    db
      .select()
      .from(auditEvent)
      .where(
        and(
          eq(auditEvent.targetType, "proposal"),
          eq(auditEvent.targetId, proposal.id),
        ),
      )
      .orderBy(desc(auditEvent.createdAt)),
  ]);
  return { proposal, a, b, audits };
}

export async function listOwnProposals(actorUserId: string) {
  const [profile] = await db
    .select({ id: memberProfile.id })
    .from(memberProfile)
    .where(eq(memberProfile.userId, actorUserId))
    .limit(1);
  if (!profile) return [];
  return db
    .select({
      id: introductionProposal.id,
      status: introductionProposal.status,
      sentAt: introductionProposal.sentAt,
      expiresAt: introductionProposal.expiresAt,
      closedAt: introductionProposal.closedAt,
      ownResponse: introductionParticipant.response,
      preview: introductionSnapshot.payload,
    })
    .from(introductionParticipant)
    .innerJoin(
      introductionProposal,
      eq(introductionProposal.id, introductionParticipant.proposalId),
    )
    .innerJoin(
      introductionSnapshot,
      and(
        eq(introductionSnapshot.proposalId, introductionProposal.id),
        eq(introductionSnapshot.recipientProfileId, profile.id),
      ),
    )
    .where(
      and(
        eq(introductionParticipant.memberProfileId, profile.id),
        ne(introductionProposal.status, "draft"),
        ne(introductionProposal.status, "ready"),
      ),
    )
    .orderBy(desc(introductionProposal.sentAt));
}

export async function getOwnProposal(actorUserId: string, proposalId: string) {
  const [profile] = await db
    .select({ id: memberProfile.id })
    .from(memberProfile)
    .where(eq(memberProfile.userId, actorUserId))
    .limit(1);
  if (!profile) return null;
  const [row] = await db
    .select({
      id: introductionProposal.id,
      status: introductionProposal.status,
      sentAt: introductionProposal.sentAt,
      expiresAt: introductionProposal.expiresAt,
      closedAt: introductionProposal.closedAt,
      ownResponse: introductionParticipant.response,
      reason: introductionSnapshot.memberFacingReason,
      snapshot: introductionSnapshot.payload,
    })
    .from(introductionParticipant)
    .innerJoin(
      introductionProposal,
      eq(introductionProposal.id, introductionParticipant.proposalId),
    )
    .innerJoin(
      introductionSnapshot,
      and(
        eq(introductionSnapshot.proposalId, introductionProposal.id),
        eq(introductionSnapshot.recipientProfileId, profile.id),
      ),
    )
    .where(
      and(
        eq(introductionProposal.id, proposalId),
        eq(introductionParticipant.memberProfileId, profile.id),
        ne(introductionProposal.status, "draft"),
        ne(introductionProposal.status, "ready"),
      ),
    )
    .limit(1);
  if (!row) return null;
  const photos = await db
    .select({ photoId: introductionSnapshotPhoto.photoId })
    .from(introductionSnapshotPhoto)
    .where(
      and(
        eq(introductionSnapshotPhoto.proposalId, proposalId),
        eq(introductionSnapshotPhoto.recipientProfileId, profile.id),
      ),
    )
    .orderBy(asc(introductionSnapshotPhoto.position));
  return { ...row, photos };
}

export async function getProposalPhotoForRecipient(input: {
  actorUserId: string;
  proposalId: string;
  photoId: string;
}) {
  const [row] = await db
    .select({ photo: profilePhoto })
    .from(introductionSnapshotPhoto)
    .innerJoin(
      memberProfile,
      eq(memberProfile.id, introductionSnapshotPhoto.recipientProfileId),
    )
    .innerJoin(
      profilePhoto,
      eq(profilePhoto.id, introductionSnapshotPhoto.photoId),
    )
    .where(
      and(
        eq(memberProfile.userId, input.actorUserId),
        eq(introductionSnapshotPhoto.proposalId, input.proposalId),
        eq(introductionSnapshotPhoto.photoId, input.photoId),
      ),
    )
    .limit(1);
  return row?.photo ?? null;
}

export async function listOwnNotifications(actorUserId: string) {
  return db
    .select()
    .from(notification)
    .where(eq(notification.userId, actorUserId))
    .orderBy(desc(notification.createdAt))
    .limit(100);
}

export async function markOwnNotificationRead(
  actorUserId: string,
  notificationId: string,
): Promise<void> {
  await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notification.id, notificationId),
        eq(notification.userId, actorUserId),
      ),
    );
}

export async function expireDueProposals(now = new Date()): Promise<number> {
  return db.transaction(async (tx) => {
    const due = await tx
      .select({ id: introductionProposal.id })
      .from(introductionProposal)
      .where(
        and(
          eq(introductionProposal.status, "sent"),
          lt(introductionProposal.expiresAt, now),
        ),
      );
    let expiredCount = 0;
    for (const item of due) {
      const changed = await tx
        .update(introductionProposal)
        .set({ status: "expired", closedAt: now })
        .where(
          and(
            eq(introductionProposal.id, item.id),
            eq(introductionProposal.status, "sent"),
          ),
        )
        .returning({ id: introductionProposal.id });
      if (changed.length === 0) continue;
      expiredCount += 1;
      await tx
        .update(introductionParticipant)
        .set({ active: false })
        .where(eq(introductionParticipant.proposalId, item.id));
      await tx.insert(auditEvent).values({
        id: randomUUID(),
        actorUserId: null,
        actorKind: "system",
        action: "proposal.expired",
        targetType: "proposal",
        targetId: item.id,
        metadata: { source: "expiration_command" },
      });
      await notifyProposalParticipants(tx, {
        proposalId: item.id,
        type: "introduction_closed",
        title: "이번 소개가 종료되었어요",
        body: "더 잘 맞는 분이 발견되면 다시 알려드릴게요.",
        event: "expired",
      });
    }
    return expiredCount;
  });
}
