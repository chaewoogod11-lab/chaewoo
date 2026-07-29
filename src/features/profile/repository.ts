import "server-only";

import { randomUUID } from "node:crypto";

import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { getProductConfig } from "@/config/product";
import {
  adminNote,
  auditEvent,
  matchingPause,
  memberProfile,
  notification,
  notificationOutbox,
  profilePhoto,
  profileReview,
  profileRevision,
  profileRevisionPhoto,
  profileSection,
  user,
} from "@/db/schema";
import type { AppRole } from "@/features/auth/guard";
import { getMatchingConfig } from "@/features/matching/config";

import {
  PROFILE_SECTIONS,
  type ProfileSectionName,
  type ProfileStatus,
} from "./constants";
import {
  assertOwnProfile,
  canEditProfile,
  canPauseProfile,
  canResumeProfile,
  canSuspendAccount,
  isStaffRole,
} from "./policy";
import { validateSubmissionReadiness } from "./submission";
import {
  profileSectionSchemas,
  type ProfileSectionPayloads,
} from "./validation";
import { planReviewTransition } from "./workflow";

type DatabaseTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type DatabaseExecutor = typeof db | DatabaseTransaction;

export type MemberProfileRecord = typeof memberProfile.$inferSelect;
export type ProfilePhotoRecord = typeof profilePhoto.$inferSelect;

async function selectProfileByUser(
  executor: DatabaseExecutor,
  userId: string,
): Promise<MemberProfileRecord | undefined> {
  return executor.query.memberProfile.findFirst({
    where: eq(memberProfile.userId, userId),
  });
}

async function selectActiveRevision(
  executor: DatabaseExecutor,
  profile: MemberProfileRecord,
) {
  return executor.query.profileRevision.findFirst({
    where: and(
      eq(profileRevision.profileId, profile.id),
      eq(profileRevision.revisionNumber, profile.activeRevisionNumber),
    ),
  });
}

export async function getOrCreateMemberProfile(
  userId: string,
): Promise<MemberProfileRecord> {
  return db.transaction(async (tx) => {
    let profile = await selectProfileByUser(tx, userId);

    if (!profile) {
      const profileId = randomUUID();
      await tx
        .insert(memberProfile)
        .values({
          id: profileId,
          userId,
        })
        .onConflictDoNothing({ target: memberProfile.userId });

      profile = await selectProfileByUser(tx, userId);
      if (!profile) {
        throw new Error("PROFILE_CREATE_FAILED");
      }

      const revision = await selectActiveRevision(tx, profile);
      if (!revision) {
        await tx.insert(profileRevision).values({
          id: randomUUID(),
          profileId: profile.id,
          revisionNumber: profile.activeRevisionNumber,
        });
      }
    }

    return profile;
  });
}

async function ensureEditableRevision(
  tx: DatabaseTransaction,
  profile: MemberProfileRecord,
) {
  const activeRevision = await selectActiveRevision(tx, profile);
  if (!activeRevision) {
    throw new Error("PROFILE_REVISION_NOT_FOUND");
  }

  if (activeRevision.state === "draft") {
    return activeRevision;
  }

  if (!canEditProfile(profile.status as ProfileStatus)) {
    throw new Error("PROFILE_NOT_EDITABLE");
  }

  const nextNumber = profile.activeRevisionNumber + 1;
  const nextId = randomUUID();
  const existingSections = await tx
    .select()
    .from(profileSection)
    .where(eq(profileSection.revisionId, activeRevision.id));

  await tx.insert(profileRevision).values({
    id: nextId,
    profileId: profile.id,
    revisionNumber: nextNumber,
  });

  if (existingSections.length > 0) {
    await tx.insert(profileSection).values(
      existingSections.map((section) => ({
        revisionId: nextId,
        section: section.section,
        visibility: section.visibility,
        payload: section.payload,
        isComplete: section.isComplete,
      })),
    );
  }

  await tx
    .update(memberProfile)
    .set({
      activeRevisionNumber: nextNumber,
      status: "draft",
      submittedAt: null,
    })
    .where(eq(memberProfile.id, profile.id));

  return {
    ...activeRevision,
    id: nextId,
    revisionNumber: nextNumber,
    state: "draft",
    submittedAt: null,
  };
}

async function calculateCompletion(
  tx: DatabaseTransaction,
  profileId: string,
  revisionId: string,
): Promise<number> {
  const sections = await tx
    .select({ section: profileSection.section })
    .from(profileSection)
    .where(
      and(
        eq(profileSection.revisionId, revisionId),
        eq(profileSection.isComplete, 1),
      ),
    );
  const photos = await tx
    .select({ id: profilePhoto.id })
    .from(profilePhoto)
    .where(
      and(
        eq(profilePhoto.profileId, profileId),
        isNull(profilePhoto.removedAt),
      ),
    );
  const completedSteps =
    sections.length +
    (photos.length === getProductConfig().profile.requiredPhotoCount ? 1 : 0);

  return Math.floor((completedSteps / 7) * 100);
}

export async function saveOwnProfileSection<
  Section extends ProfileSectionName,
>(
  userId: string,
  section: Section,
  untrustedPayload: unknown,
): Promise<void> {
  const payload = profileSectionSchemas[section].parse(
    untrustedPayload,
  ) as ProfileSectionPayloads[Section];
  if (section === "basic") {
    const basic = payload as ProfileSectionPayloads["basic"];
    const profileConfig = getProductConfig().profile;
    if (!profileConfig.relationshipGoals.includes(basic.relationshipGoal)) {
      throw new Error("PROFILE_RELATIONSHIP_GOAL_NOT_CONFIGURED");
    }
    if (
      !profileConfig.activityRegions.some(
        (region) =>
          basic.region === region || basic.region.startsWith(`${region} `),
      )
    ) {
      throw new Error("PROFILE_ACTIVITY_REGION_NOT_CONFIGURED");
    }
  }
  if (section === "introduction") {
    const introduction = String(
      (payload as ProfileSectionPayloads["introduction"]).introduction,
    ).trim();
    const limits = getProductConfig().profile.introductionLength;
    if (
      introduction.length < limits.min ||
      introduction.length > limits.max
    ) {
      throw new Error("PROFILE_INTRODUCTION_LENGTH_INVALID");
    }
  }

  await getOrCreateMemberProfile(userId);
  await db.transaction(async (tx) => {
    const profile = await selectProfileByUser(tx, userId);
    if (!profile) throw new Error("PROFILE_NOT_FOUND");
    assertOwnProfile(userId, profile.userId);

    const revision = await ensureEditableRevision(tx, profile);
    const visibility =
      section === "basic" || section === "introduction"
        ? "candidate_preview"
        : "operator_private";

    await tx
      .insert(profileSection)
      .values({
        revisionId: revision.id,
        section,
        visibility,
        payload,
        isComplete: 1,
      })
      .onConflictDoUpdate({
        target: [profileSection.revisionId, profileSection.section],
        set: {
          visibility,
          payload,
          isComplete: 1,
          updatedAt: new Date(),
        },
      });

    const completionPercent = await calculateCompletion(
      tx,
      profile.id,
      revision.id,
    );
    await tx
      .update(memberProfile)
      .set({ completionPercent })
      .where(eq(memberProfile.id, profile.id));
  });
}

export async function getOwnProfileWorkspace(userId: string) {
  await getOrCreateMemberProfile(userId);

  const profile = await db.query.memberProfile.findFirst({
    where: eq(memberProfile.userId, userId),
    with: {
      revisions: {
        orderBy: [desc(profileRevision.revisionNumber)],
        limit: 1,
        with: { sections: true },
      },
      photos: {
        where: isNull(profilePhoto.removedAt),
        orderBy: [asc(profilePhoto.position)],
      },
      reviews: {
        orderBy: [desc(profileReview.createdAt)],
        limit: 1,
      },
      pauses: {
        orderBy: [desc(matchingPause.startedAt)],
        limit: 1,
      },
    },
  });

  if (!profile) throw new Error("PROFILE_NOT_FOUND");
  assertOwnProfile(userId, profile.userId);
  return profile;
}

export async function getOwnSectionPayload(
  userId: string,
  section: ProfileSectionName,
): Promise<Record<string, unknown>> {
  const workspace = await getOwnProfileWorkspace(userId);
  const revision = workspace.revisions[0];
  const row = revision?.sections.find((item) => item.section === section);
  return row?.payload ?? {};
}

export async function prepareOwnPhotoUpload(userId: string) {
  await getOrCreateMemberProfile(userId);
  return db.transaction(async (tx) => {
    const profile = await selectProfileByUser(tx, userId);
    if (!profile) throw new Error("PROFILE_NOT_FOUND");
    assertOwnProfile(userId, profile.userId);

    const revision = await ensureEditableRevision(tx, profile);
    const photos = await tx
      .select()
      .from(profilePhoto)
      .where(
        and(
          eq(profilePhoto.profileId, profile.id),
          isNull(profilePhoto.removedAt),
        ),
      )
      .orderBy(asc(profilePhoto.position));

    const requiredPhotoCount = getProductConfig().profile.requiredPhotoCount;
    if (photos.length >= requiredPhotoCount) {
      throw new Error("PHOTO_LIMIT_REACHED");
    }

    const usedPositions = new Set(photos.map((photo) => photo.position));
    const position = Array.from(
      { length: requiredPhotoCount },
      (_, index) => index + 1,
    ).find((candidate) => !usedPositions.has(candidate));
    if (!position) throw new Error("PHOTO_LIMIT_REACHED");

    return { profile, revision, position };
  });
}

export async function createOwnPhotoRecord(input: {
  userId: string;
  profileId: string;
  storageKey: string;
  position: number;
  contentType: "image/jpeg" | "image/png" | "image/webp";
  byteSize: number;
  checksumSha256: string;
}) {
  return db.transaction(async (tx) => {
    const profile = await selectProfileByUser(tx, input.userId);
    if (!profile || profile.id !== input.profileId) {
      throw new Error("PROFILE_FORBIDDEN");
    }
    assertOwnProfile(input.userId, profile.userId);
    if (!canEditProfile(profile.status as ProfileStatus)) {
      throw new Error("PROFILE_NOT_EDITABLE");
    }
    const activeRevision = await selectActiveRevision(tx, profile);
    if (!activeRevision || activeRevision.state !== "draft") {
      throw new Error("PROFILE_NOT_EDITABLE");
    }
    const activePhotos = await tx
      .select({ id: profilePhoto.id, position: profilePhoto.position })
      .from(profilePhoto)
      .where(
        and(
          eq(profilePhoto.profileId, profile.id),
          isNull(profilePhoto.removedAt),
        ),
      );
    if (
      activePhotos.length >= getProductConfig().profile.requiredPhotoCount ||
      activePhotos.some((photo) => photo.position === input.position)
    ) {
      throw new Error("PHOTO_LIMIT_REACHED");
    }

    const [photo] = await tx
      .insert(profilePhoto)
      .values({
        id: randomUUID(),
        profileId: profile.id,
        storageKey: input.storageKey,
        position: input.position,
        contentType: input.contentType,
        byteSize: input.byteSize,
        checksumSha256: input.checksumSha256,
      })
      .returning();

    const completionPercent = await calculateCompletion(
      tx,
      profile.id,
      activeRevision.id,
    );
    await tx
      .update(memberProfile)
      .set({ completionPercent })
      .where(eq(memberProfile.id, profile.id));

    return photo;
  });
}

export async function getPhotoForAuthorizedActor(input: {
  photoId: string;
  actorUserId: string;
  actorRole: AppRole;
}) {
  const [row] = await db
    .select({
      photo: profilePhoto,
      ownerUserId: memberProfile.userId,
    })
    .from(profilePhoto)
    .innerJoin(
      memberProfile,
      eq(memberProfile.id, profilePhoto.profileId),
    )
    .where(
      and(
        eq(profilePhoto.id, input.photoId),
        isNull(profilePhoto.removedAt),
      ),
    )
    .limit(1);

  if (!row) return null;
  if (
    row.ownerUserId !== input.actorUserId &&
    !isStaffRole(input.actorRole)
  ) {
    throw new Error("PHOTO_FORBIDDEN");
  }
  return row.photo;
}

export async function removeOwnPhoto(userId: string, photoId: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        photo: profilePhoto,
        ownerUserId: memberProfile.userId,
        status: memberProfile.status,
      })
      .from(profilePhoto)
      .innerJoin(
        memberProfile,
        eq(memberProfile.id, profilePhoto.profileId),
      )
      .where(
        and(eq(profilePhoto.id, photoId), isNull(profilePhoto.removedAt)),
      )
      .limit(1);

    if (!row) return null;
    assertOwnProfile(userId, row.ownerUserId);
    if (!canEditProfile(row.status as ProfileStatus)) {
      throw new Error("PROFILE_NOT_EDITABLE");
    }

    const [referenceCount] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(profileRevisionPhoto)
      .where(eq(profileRevisionPhoto.photoId, photoId));

    await tx
      .update(profilePhoto)
      .set({ removedAt: new Date() })
      .where(eq(profilePhoto.id, photoId));

    const remaining = await tx
      .select()
      .from(profilePhoto)
      .where(
        and(
          eq(profilePhoto.profileId, row.photo.profileId),
          isNull(profilePhoto.removedAt),
        ),
      )
      .orderBy(asc(profilePhoto.position));
    for (const [index, photo] of remaining.entries()) {
      const nextPosition = index + 1;
      if (photo.position !== nextPosition) {
        await tx
          .update(profilePhoto)
          .set({ position: nextPosition })
          .where(eq(profilePhoto.id, photo.id));
      }
    }

    const profile = await tx.query.memberProfile.findFirst({
      where: eq(memberProfile.id, row.photo.profileId),
    });
    if (!profile) throw new Error("PROFILE_NOT_FOUND");
    const revision = await selectActiveRevision(tx, profile);
    if (!revision) throw new Error("PROFILE_REVISION_NOT_FOUND");
    const completionPercent = await calculateCompletion(
      tx,
      profile.id,
      revision.id,
    );
    await tx
      .update(memberProfile)
      .set({ completionPercent })
      .where(eq(memberProfile.id, profile.id));

    return {
      photo: row.photo,
      shouldDeleteStoredObject: (referenceCount?.count ?? 0) === 0,
    };
  });
}

export async function reorderOwnPhotos(
  userId: string,
  orderedPhotoIds: string[],
): Promise<void> {
  const requiredPhotoCount = getProductConfig().profile.requiredPhotoCount;
  if (
    orderedPhotoIds.length !== requiredPhotoCount ||
    new Set(orderedPhotoIds).size !== requiredPhotoCount
  ) {
    throw new Error("PHOTO_ORDER_INVALID");
  }

  await db.transaction(async (tx) => {
    const rows = await tx
      .select({
        id: profilePhoto.id,
        ownerUserId: memberProfile.userId,
        status: memberProfile.status,
      })
      .from(profilePhoto)
      .innerJoin(
        memberProfile,
        eq(memberProfile.id, profilePhoto.profileId),
      )
      .where(
        and(
          inArray(profilePhoto.id, orderedPhotoIds),
          isNull(profilePhoto.removedAt),
        ),
      );

    if (
      rows.length !== requiredPhotoCount ||
      rows.some((row) => row.ownerUserId !== userId)
    ) {
      throw new Error("PROFILE_FORBIDDEN");
    }
    if (!canEditProfile(rows[0]!.status as ProfileStatus)) {
      throw new Error("PROFILE_NOT_EDITABLE");
    }

    const reorderMarker = new Date();
    await tx
      .update(profilePhoto)
      .set({ removedAt: reorderMarker })
      .where(inArray(profilePhoto.id, orderedPhotoIds));
    for (const [index, id] of orderedPhotoIds.entries()) {
      await tx
        .update(profilePhoto)
        .set({ position: index + 1 })
        .where(eq(profilePhoto.id, id));
    }
    await tx
      .update(profilePhoto)
      .set({ removedAt: null })
      .where(inArray(profilePhoto.id, orderedPhotoIds));
  });
}

export async function submitOwnProfile(userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [accountRow] = await tx
      .select({
        profile: memberProfile,
        birthDate: user.birthDate,
      })
      .from(memberProfile)
      .innerJoin(user, eq(user.id, memberProfile.userId))
      .where(eq(memberProfile.userId, userId))
      .limit(1);

    if (!accountRow) throw new Error("PROFILE_NOT_FOUND");
    assertOwnProfile(userId, accountRow.profile.userId);
    if (
      !["draft", "changes_requested", "rejected"].includes(
        accountRow.profile.status,
      )
    ) {
      throw new Error("PROFILE_NOT_SUBMITTABLE");
    }

    const revision = await selectActiveRevision(tx, accountRow.profile);
    if (!revision || revision.state !== "draft") {
      throw new Error("PROFILE_NOT_SUBMITTABLE");
    }
    const sectionRows = await tx
      .select()
      .from(profileSection)
      .where(eq(profileSection.revisionId, revision.id));
    const photoRows = await tx
      .select()
      .from(profilePhoto)
      .where(
        and(
          eq(profilePhoto.profileId, accountRow.profile.id),
          isNull(profilePhoto.removedAt),
        ),
      )
      .orderBy(asc(profilePhoto.position));
    const sectionPayloads = Object.fromEntries(
      sectionRows.map((section) => [section.section, section.payload]),
    );
    const profileConfig = getProductConfig().profile;
    const readiness = validateSubmissionReadiness(
      {
        birthDate: accountRow.birthDate,
        sectionPayloads,
        photoCount: photoRows.length,
      },
      undefined,
      {
        requiredPhotoCount: profileConfig.requiredPhotoCount,
        minimumMemberAge: profileConfig.minimumMemberAge,
        introductionMinLength: profileConfig.introductionLength.min,
        introductionMaxLength: profileConfig.introductionLength.max,
      },
    );
    if (!readiness.ready) {
      throw new Error(`PROFILE_INCOMPLETE:${readiness.reasons.join(",")}`);
    }

    const submittedAt = new Date();
    await tx
      .update(profileRevision)
      .set({ state: "superseded" })
      .where(
        and(
          eq(profileRevision.profileId, accountRow.profile.id),
          ne(profileRevision.id, revision.id),
          eq(profileRevision.state, "submitted"),
        ),
      );
    await tx
      .update(profileRevision)
      .set({ state: "submitted", submittedAt })
      .where(eq(profileRevision.id, revision.id));
    await tx.insert(profileRevisionPhoto).values(
      photoRows.map((photo) => ({
        revisionId: revision.id,
        photoId: photo.id,
        position: photo.position,
      })),
    );
    await tx
      .update(memberProfile)
      .set({
        status: "submitted",
        completionPercent: 100,
        submittedAt,
      })
      .where(eq(memberProfile.id, accountRow.profile.id));
  });
}

export async function pauseOwnMatching(userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const profile = await selectProfileByUser(tx, userId);
    if (!profile) throw new Error("PROFILE_NOT_FOUND");
    assertOwnProfile(userId, profile.userId);
    if (!canPauseProfile(profile.status as ProfileStatus)) {
      throw new Error("PROFILE_NOT_PAUSABLE");
    }
    const pauseId = randomUUID();
    await tx.insert(matchingPause).values({
      id: pauseId,
      profileId: profile.id,
      actorUserId: userId,
      reason: "회원 요청",
    });
    await tx
      .update(memberProfile)
      .set({ status: "paused" })
      .where(eq(memberProfile.id, profile.id));
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: userId,
      action: "profile.pause.member",
      targetType: "profile",
      targetId: profile.id,
      metadata: { pauseId },
    });
  });
}

export async function resumeOwnMatching(userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const profile = await selectProfileByUser(tx, userId);
    if (!profile) throw new Error("PROFILE_NOT_FOUND");
    assertOwnProfile(userId, profile.userId);
    if (!canResumeProfile(profile.status as ProfileStatus)) {
      throw new Error("PROFILE_NOT_RESUMABLE");
    }
    const [activePause] = await tx
      .select()
      .from(matchingPause)
      .where(
        and(
          eq(matchingPause.profileId, profile.id),
          isNull(matchingPause.resumedAt),
        ),
      )
      .orderBy(desc(matchingPause.startedAt))
      .limit(1);
    if (!activePause) throw new Error("ACTIVE_PAUSE_NOT_FOUND");

    await tx
      .update(matchingPause)
      .set({ resumedAt: new Date() })
      .where(eq(matchingPause.id, activePause.id));
    await tx
      .update(memberProfile)
      .set({ status: "approved" })
      .where(eq(memberProfile.id, profile.id));
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: userId,
      action: "profile.resume.member",
      targetType: "profile",
      targetId: profile.id,
      metadata: { pauseId: activePause.id },
    });
  });
}

export async function listProfilesForStaff(filters: {
  status?: ProfileStatus;
  query?: string;
}) {
  const conditions = [];
  if (filters.status) conditions.push(eq(memberProfile.status, filters.status));
  if (filters.query) {
    const escaped = filters.query.replaceAll("%", "\\%").replaceAll("_", "\\_");
    conditions.push(
      sql`(${user.name} ilike ${`%${escaped}%`} escape '\\' or ${user.email} ilike ${`%${escaped}%`} escape '\\')`,
    );
  }

  return db
    .select({
      profile: memberProfile,
      member: {
        id: user.id,
        name: user.name,
        email: user.email,
        phoneNumber: user.phoneNumber,
        role: user.role,
        accountStatus: user.accountStatus,
      },
    })
    .from(memberProfile)
    .innerJoin(user, eq(user.id, memberProfile.userId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(memberProfile.updatedAt))
    .limit(100);
}

export async function getProfileForStaff(profileId: string) {
  const profile = await db.query.memberProfile.findFirst({
    where: eq(memberProfile.id, profileId),
    with: {
      user: true,
      revisions: {
        orderBy: [desc(profileRevision.revisionNumber)],
        with: {
          sections: true,
          photos: { orderBy: [asc(profileRevisionPhoto.position)] },
        },
      },
      photos: {
        where: isNull(profilePhoto.removedAt),
        orderBy: [asc(profilePhoto.position)],
      },
      reviews: { orderBy: [desc(profileReview.createdAt)] },
      notes: { orderBy: [desc(adminNote.createdAt)] },
      pauses: { orderBy: [desc(matchingPause.startedAt)] },
    },
  });
  return profile ?? null;
}

export async function recordStaffReview(input: {
  actorUserId: string;
  actorRole: AppRole;
  profileId: string;
  decision: "under_review" | "approved" | "changes_requested" | "rejected";
  memberMessage: string;
  internalReason: string;
}): Promise<{ profileUserId: string; nextStatus: ProfileStatus }> {
  return db.transaction(async (tx) => {
    const profile = await tx.query.memberProfile.findFirst({
      where: eq(memberProfile.id, input.profileId),
    });
    if (!profile) throw new Error("PROFILE_NOT_FOUND");
    const plan = planReviewTransition({
      actorRole: input.actorRole,
      currentStatus: profile.status as ProfileStatus,
      decision: input.decision,
      memberMessage: input.memberMessage,
      internalReason: input.internalReason,
    });
    const revision = await selectActiveRevision(tx, profile);
    if (!revision || revision.state !== "submitted") {
      throw new Error("SUBMITTED_REVISION_NOT_FOUND");
    }

    const now = new Date();
    await tx.insert(profileReview).values({
      id: randomUUID(),
      profileId: profile.id,
      revisionId: revision.id,
      reviewerId: input.actorUserId,
      decision: plan.nextStatus,
      memberMessage: plan.memberVisibleMessage,
      internalReason: plan.internalReason,
    });
    await tx
      .update(memberProfile)
      .set({
        status: plan.nextStatus,
        reviewedAt: now,
        approvedAt: plan.nextStatus === "approved" ? now : profile.approvedAt,
      })
      .where(eq(memberProfile.id, profile.id));
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      action: plan.audit.action,
      targetType: "profile",
      targetId: profile.id,
      metadata: {
        revisionId: revision.id,
        ...plan.audit.metadata,
      },
    });
    if (plan.nextStatus === "changes_requested") {
      const dedupeKey = `profile:${profile.id}:revision:${revision.id}:changes-requested`;
      await tx
        .insert(notification)
        .values({
          id: randomUUID(),
          userId: profile.userId,
          proposalId: null,
          type: "profile_changes_requested",
          title: "프로필에서 확인할 내용이 있어요",
          body: "운영자 안내를 확인하고 필요한 내용을 수정해주세요.",
          dedupeKey,
        })
        .onConflictDoNothing({ target: notification.dedupeKey });
      await tx
        .insert(notificationOutbox)
        .values({
          id: randomUUID(),
          userId: profile.userId,
          proposalId: null,
          eventType: "profile_changes_requested",
          dedupeKey,
          payload: { profileId: profile.id },
          status:
            getMatchingConfig().PROPOSAL_EXTERNAL_NOTIFICATIONS_ENABLED &&
            getMatchingConfig().EXTERNAL_NOTIFICATIONS_ENABLED
              ? "pending"
              : "disabled",
        })
        .onConflictDoNothing({ target: notificationOutbox.dedupeKey });
    }
    return {
      profileUserId: profile.userId,
      nextStatus: plan.nextStatus,
    };
  });
}

export async function createStaffNote(input: {
  actorUserId: string;
  actorRole: AppRole;
  profileId: string;
  body: string;
}): Promise<void> {
  if (!isStaffRole(input.actorRole)) throw new Error("ADMIN_FORBIDDEN");
  await db.transaction(async (tx) => {
    const noteId = randomUUID();
    await tx.insert(adminNote).values({
      id: noteId,
      profileId: input.profileId,
      authorId: input.actorUserId,
      body: input.body,
    });
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      action: "profile.note.create",
      targetType: "admin_note",
      targetId: noteId,
      metadata: { profileId: input.profileId },
    });
  });
}

export async function pauseProfileAsStaff(input: {
  actorUserId: string;
  actorRole: AppRole;
  profileId: string;
  reason: string;
}): Promise<void> {
  if (!isStaffRole(input.actorRole)) throw new Error("ADMIN_FORBIDDEN");
  await db.transaction(async (tx) => {
    const profile = await tx.query.memberProfile.findFirst({
      where: eq(memberProfile.id, input.profileId),
    });
    if (!profile || !canPauseProfile(profile.status as ProfileStatus)) {
      throw new Error("PROFILE_NOT_PAUSABLE");
    }
    const pauseId = randomUUID();
    await tx.insert(matchingPause).values({
      id: pauseId,
      profileId: profile.id,
      actorUserId: input.actorUserId,
      reason: input.reason,
    });
    await tx
      .update(memberProfile)
      .set({ status: "paused" })
      .where(eq(memberProfile.id, profile.id));
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      action: "profile.pause.staff",
      targetType: "profile",
      targetId: profile.id,
      metadata: { pauseId, fromStatus: profile.status },
    });
  });
}

export async function suspendMemberAccount(input: {
  actorUserId: string;
  actorRole: AppRole;
  targetUserId: string;
  reason: string;
}): Promise<void> {
  if (!canSuspendAccount(input.actorRole)) throw new Error("ADMIN_FORBIDDEN");
  await db.transaction(async (tx) => {
    const [target] = await tx
      .select({ accountStatus: user.accountStatus })
      .from(user)
      .where(eq(user.id, input.targetUserId))
      .limit(1);
    if (!target) throw new Error("ACCOUNT_NOT_FOUND");
    await tx
      .update(user)
      .set({ accountStatus: "suspended" })
      .where(eq(user.id, input.targetUserId));
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      action: "account.suspend",
      targetType: "account",
      targetId: input.targetUserId,
      metadata: {
        fromStatus: target.accountStatus,
        toStatus: "suspended",
        reason: input.reason,
      },
    });
  });
}

export async function getAdminSummary() {
  const rows = await db
    .select({
      status: memberProfile.status,
      count: sql<number>`count(*)::int`,
    })
    .from(memberProfile)
    .groupBy(memberProfile.status);
  return Object.fromEntries(rows.map((row) => [row.status, row.count]));
}

export async function getRecentAuditEvents(limit = 50) {
  return db
    .select()
    .from(auditEvent)
    .orderBy(desc(auditEvent.createdAt))
    .limit(Math.min(limit, 100));
}

export function hasAllProfileSections(
  sections: Array<{ section: string }>,
): boolean {
  const names = new Set(sections.map((section) => section.section));
  return PROFILE_SECTIONS.every((section) => names.has(section));
}
