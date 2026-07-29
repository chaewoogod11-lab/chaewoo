"use server";

import { redirect } from "next/navigation";

import { requireRole } from "@/features/auth/guard";
import { recordAnalyticsEventSafely } from "@/features/analytics/repository";
import {
  createStaffNote,
  pauseProfileAsStaff,
  recordStaffReview,
  suspendMemberAccount,
} from "@/features/profile/repository";
import {
  adminNoteSchema,
  matchingPauseSchema,
  reviewDecisionSchema,
} from "@/features/profile/validation";

function stringValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function detailPath(profileId: string, result: string): string {
  return `/admin/members/${profileId}?result=${result}`;
}

export async function reviewProfileAction(formData: FormData) {
  const session = await requireRole(["operator", "admin"]);
  const parsed = reviewDecisionSchema.safeParse({
    profileId: stringValue(formData, "profileId"),
    decision: stringValue(formData, "decision"),
    memberMessage: stringValue(formData, "memberMessage"),
    internalReason: stringValue(formData, "internalReason"),
  });
  if (!parsed.success) {
    const profileId = stringValue(formData, "profileId");
    redirect(detailPath(profileId, "invalid-review"));
  }
  const result = await recordStaffReview({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    ...parsed.data,
  });
  if (result.nextStatus === "approved") {
    await recordAnalyticsEventSafely({
      eventName: "profile_approved",
      userId: result.profileUserId,
      route: `/admin/members/${parsed.data.profileId}`,
      properties: { role: session.user.role },
    });
  }
  redirect(detailPath(parsed.data.profileId, "reviewed"));
}

export async function createAdminNoteAction(formData: FormData) {
  const session = await requireRole(["operator", "admin"]);
  const parsed = adminNoteSchema.safeParse({
    profileId: stringValue(formData, "profileId"),
    body: stringValue(formData, "body"),
  });
  if (!parsed.success) {
    redirect(detailPath(stringValue(formData, "profileId"), "invalid-note"));
  }
  await createStaffNote({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    ...parsed.data,
  });
  redirect(detailPath(parsed.data.profileId, "noted"));
}

export async function pauseProfileAction(formData: FormData) {
  const session = await requireRole(["operator", "admin"]);
  const parsed = matchingPauseSchema.safeParse({
    profileId: stringValue(formData, "profileId"),
    reason: stringValue(formData, "reason"),
  });
  if (!parsed.success) {
    redirect(detailPath(stringValue(formData, "profileId"), "invalid-pause"));
  }
  await pauseProfileAsStaff({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    ...parsed.data,
  });
  redirect(detailPath(parsed.data.profileId, "paused"));
}

export async function suspendAccountAction(formData: FormData) {
  const session = await requireRole(["admin"]);
  const profileId = stringValue(formData, "profileId");
  const targetUserId = stringValue(formData, "targetUserId");
  const reason = stringValue(formData, "reason").trim();
  if (!profileId || !targetUserId || reason.length < 5 || reason.length > 500) {
    redirect(detailPath(profileId, "invalid-suspension"));
  }
  await suspendMemberAccount({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    targetUserId,
    reason,
  });
  redirect(detailPath(profileId, "suspended"));
}
