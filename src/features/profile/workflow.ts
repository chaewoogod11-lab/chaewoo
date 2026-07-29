import type { AppRole } from "@/features/auth/guard";

import type { ProfileStatus } from "./constants";
import { isStaffRole } from "./policy";

export type ReviewDecision =
  | "under_review"
  | "approved"
  | "changes_requested"
  | "rejected";

export type ReviewTransitionPlan = {
  nextStatus: ReviewDecision;
  memberVisibleMessage: string | null;
  internalReason: string | null;
  audit: {
    action: `profile.review.${ReviewDecision}`;
    metadata: {
      fromStatus: ProfileStatus;
      toStatus: ReviewDecision;
      hasMemberMessage: boolean;
      hasInternalReason: boolean;
    };
  };
};

export function planReviewTransition(input: {
  actorRole: AppRole;
  currentStatus: ProfileStatus;
  decision: ReviewDecision;
  memberMessage: string;
  internalReason: string;
}): ReviewTransitionPlan {
  if (!isStaffRole(input.actorRole)) {
    throw new Error("ADMIN_FORBIDDEN");
  }

  const allowedSources =
    input.decision === "under_review"
      ? ["submitted"]
      : ["submitted", "under_review"];
  if (!allowedSources.includes(input.currentStatus)) {
    throw new Error("REVIEW_TRANSITION_INVALID");
  }
  if (
    (input.decision === "changes_requested" ||
      input.decision === "rejected") &&
    input.memberMessage.trim().length < 10
  ) {
    throw new Error("MEMBER_MESSAGE_REQUIRED");
  }

  return {
    nextStatus: input.decision,
    memberVisibleMessage: input.memberMessage.trim() || null,
    internalReason: input.internalReason.trim() || null,
    audit: {
      action: `profile.review.${input.decision}`,
      metadata: {
        fromStatus: input.currentStatus,
        toStatus: input.decision,
        hasMemberMessage: input.memberMessage.trim().length > 0,
        hasInternalReason: input.internalReason.trim().length > 0,
      },
    },
  };
}
