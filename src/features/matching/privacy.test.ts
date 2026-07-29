import { describe, expect, it } from "vitest";

import { buildLimitedSnapshot } from "./snapshot";
import { matchingProfile } from "./test-fixtures";
import {
  containsContactInformation,
  memberFacingReasonSchema,
} from "./validation";

describe("member proposal privacy", () => {
  it("builds an immutable limited snapshot without private fields", () => {
    const profile = matchingProfile({
      profileId: "private-profile-identifier",
      userId: "private-user-identifier",
    });
    const snapshot = buildLimitedSnapshot(profile, 31);
    const serialized = JSON.stringify(snapshot);

    expect(snapshot.displayName).toBe(profile.sections.basic.nickname);
    expect(snapshot.occupationDisplay).toBeDefined();
    expect(snapshot.religion).toBeUndefined();
    expect(snapshot.heightCm).toBeUndefined();
    expect(snapshot.military).toBeUndefined();
    expect(serialized).not.toContain(profile.userId);
    expect(serialized).not.toContain(profile.profileId);
    expect(serialized).not.toContain("phone");
    expect(serialized).not.toContain("email");
    profile.sections.basic.nickname = "수정된이름";
    expect(snapshot.displayName).not.toBe("수정된이름");
  });

  it("discloses optional fields only when product policy enables them", () => {
    const profile = matchingProfile({
      profileId: "profile-for-disclosure-test",
      userId: "user-for-disclosure-test",
    });
    const snapshot = buildLimitedSnapshot(profile, 31, {
      occupation: false,
      religion: true,
      height: true,
      military: true,
    });

    expect(snapshot.occupationDisplay).toBeUndefined();
    expect(snapshot.religion).toBe(profile.sections.basic.religion);
    expect(snapshot.heightCm).toBe(profile.sections.basic.heightCm);
    expect(snapshot.military).toBe(profile.sections.basic.military);
  });

  it.each([
    "010-1234-5678",
    "member@example.com",
    "https://example.com",
    "인스타 example_id",
    "@example_id",
  ])("detects prohibited contact information: %s", (value) => {
    expect(containsContactInformation(value)).toBe(true);
  });

  it("requires three concrete sentences and rejects scores or contact details", () => {
    const valid =
      "두 분 모두 바쁜 평일 뒤에는 조용히 쉬면서도 주말에는 새로운 전시와 동네를 찾아보는 생활을 좋아합니다. 서로의 개인 시간을 존중하면서 필요한 감정을 솔직하게 표현하고 싶다는 관계 기대도 비슷합니다. 갈등을 오래 미루지 않고 차분하게 대화하려는 점이 닮아 자연스럽게 신뢰를 쌓을 수 있을 것 같아 소개드립니다.";
    expect(memberFacingReasonSchema.safeParse(valid).success).toBe(true);
    expect(memberFacingReasonSchema.safeParse("궁합 점수 90%입니다.").success).toBe(
      false,
    );
    expect(
      memberFacingReasonSchema.safeParse(
        `${valid} 연락은 010-1234-5678로 해주세요.`,
      ).success,
    ).toBe(false);
  });
});
