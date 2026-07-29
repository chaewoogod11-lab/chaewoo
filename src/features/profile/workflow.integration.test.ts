import { describe, expect, it } from "vitest";

import { planReviewTransition } from "./workflow";

describe("profile review workflow integration", () => {
  it("moves a submitted profile into review and produces an audit event", () => {
    const plan = planReviewTransition({
      actorRole: "operator",
      currentStatus: "submitted",
      decision: "under_review",
      memberMessage: "",
      internalReason: "사진과 답변 확인 시작",
    });

    expect(plan.nextStatus).toBe("under_review");
    expect(plan.audit).toEqual({
      action: "profile.review.under_review",
      metadata: {
        fromStatus: "submitted",
        toStatus: "under_review",
        hasMemberMessage: false,
        hasInternalReason: true,
      },
    });
  });

  it("keeps the member-facing change request separate from internal notes", () => {
    const plan = planReviewTransition({
      actorRole: "operator",
      currentStatus: "under_review",
      decision: "changes_requested",
      memberMessage: "두 번째 사진을 최근 정면 사진으로 바꿔주세요.",
      internalReason: "현재 사진으로 얼굴 식별이 어려움",
    });

    expect(plan.memberVisibleMessage).toBe(
      "두 번째 사진을 최근 정면 사진으로 바꿔주세요.",
    );
    expect(plan.internalReason).toBe("현재 사진으로 얼굴 식별이 어려움");
    expect(plan.audit.action).toBe("profile.review.changes_requested");
    expect(plan.audit.metadata.hasMemberMessage).toBe(true);
  });

  it("denies review decisions from members", () => {
    expect(() =>
      planReviewTransition({
        actorRole: "member",
        currentStatus: "submitted",
        decision: "approved",
        memberMessage: "",
        internalReason: "",
      }),
    ).toThrow("ADMIN_FORBIDDEN");
  });

  it("does not allow silent change requests", () => {
    expect(() =>
      planReviewTransition({
        actorRole: "admin",
        currentStatus: "under_review",
        decision: "changes_requested",
        memberMessage: "",
        internalReason: "내부 사유만 작성",
      }),
    ).toThrow("MEMBER_MESSAGE_REQUIRED");
  });
});
