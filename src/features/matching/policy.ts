import type { AppRole } from "@/features/auth/guard";

export function canManageMatching(role: AppRole): boolean {
  return role === "operator" || role === "admin";
}

export function canResetProposal(role: AppRole): boolean {
  return role === "admin";
}

export function canReadMemberProposal(
  actorUserId: string,
  participantUserIds: readonly string[],
): boolean {
  return participantUserIds.includes(actorUserId);
}

