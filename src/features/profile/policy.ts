import type { AppRole } from "@/features/auth/guard";

import type { ProfileStatus } from "./constants";

export type ProfileActor = {
  userId: string;
  role: AppRole;
};

export function isStaffRole(role: AppRole): boolean {
  return role === "operator" || role === "admin";
}

export function canAccessPrivatePhoto(
  actor: ProfileActor,
  ownerUserId: string,
): boolean {
  return actor.userId === ownerUserId || isStaffRole(actor.role);
}

export function canAccessMemberProfile(
  actor: ProfileActor,
  ownerUserId: string,
): boolean {
  return actor.userId === ownerUserId || isStaffRole(actor.role);
}

export function canUseAdminArea(role: AppRole): boolean {
  return isStaffRole(role);
}

export function canSuspendAccount(role: AppRole): boolean {
  return role === "admin";
}

export function canEditProfile(status: ProfileStatus): boolean {
  return (
    status === "draft" ||
    status === "changes_requested" ||
    status === "approved" ||
    status === "rejected"
  );
}

export function canSubmitProfile(status: ProfileStatus): boolean {
  return (
    status === "draft" ||
    status === "changes_requested" ||
    status === "rejected"
  );
}

export function canPauseProfile(status: ProfileStatus): boolean {
  return status === "approved";
}

export function canResumeProfile(status: ProfileStatus): boolean {
  return status === "paused";
}

export function assertOwnProfile(
  actorUserId: string,
  profileOwnerUserId: string,
): void {
  if (actorUserId !== profileOwnerUserId) {
    throw new Error("PROFILE_FORBIDDEN");
  }
}

export function assertStaff(role: AppRole): void {
  if (!isStaffRole(role)) {
    throw new Error("ADMIN_FORBIDDEN");
  }
}
