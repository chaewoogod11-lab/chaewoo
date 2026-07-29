import { describe, expect, it } from "vitest";

import { evaluatePairEligibility } from "./eligibility";
import { matchingProfile } from "./test-fixtures";

const context = {
  blocked: false,
  previouslyIntroduced: false,
  repeatOverride: false,
};

function pair() {
  const a = matchingProfile({ profileId: "a", userId: "user-a" });
  const b = matchingProfile({
    profileId: "b",
    userId: "user-b",
    gender: "man",
    desiredGender: "woman",
    birthDate: "1993-02-10",
  });
  return { a, b };
}

describe("bilateral matching eligibility", () => {
  it("accepts a mutually eligible approved pair", () => {
    const { a, b } = pair();
    expect(evaluatePairEligibility(a, b, context, "2026-07-28")).toEqual({
      eligible: true,
      reasons: [],
    });
  });

  it.each([
    ["unapproved", { profileStatus: "submitted" as const }, "PROFILE_NOT_APPROVED_A"],
    ["paused", { profileStatus: "paused" as const }, "PROFILE_NOT_APPROVED_A"],
    ["suspended", { accountStatus: "suspended" as const }, "ACCOUNT_INACTIVE_A"],
    ["deleted", { accountStatus: "deleted" as const }, "ACCOUNT_INACTIVE_A"],
    ["active proposal", { hasActiveProposal: true }, "ACTIVE_PROPOSAL_A"],
  ])("excludes %s members", (_label, override, reason) => {
    const { a, b } = pair();
    expect(
      evaluatePairEligibility({ ...a, ...override }, b, context, "2026-07-28")
        .reasons,
    ).toContain(reason);
  });

  it("enforces required ages in both directions", () => {
    const { a, b } = pair();
    const bWithNarrowAge = {
      ...b,
      sections: {
        ...b.sections,
        preferences: {
          ...b.sections.preferences,
          minAge: 40,
          maxAge: 50,
          ageImportance: "must" as const,
        },
      },
    };
    expect(
      evaluatePairEligibility(a, bWithNarrowAge, context, "2026-07-28").reasons,
    ).toContain("AGE_REQUIRED_MISMATCH_B_TO_A");
  });

  it("enforces gender preferences in both directions", () => {
    const { a, b } = pair();
    expect(
      evaluatePairEligibility(
        a,
        { ...b, desiredGender: "man" },
        context,
        "2026-07-28",
      ).reasons,
    ).toContain("GENDER_MISMATCH_B_TO_A");
  });

  it("excludes required smoking conflicts", () => {
    const { a, b } = pair();
    const smoker = {
      ...b,
      sections: {
        ...b.sections,
        basic: { ...b.sections.basic, smoking: "regularly" as const },
      },
    };
    expect(
      evaluatePairEligibility(a, smoker, context, "2026-07-28").reasons,
    ).toContain("SMOKING_REQUIRED_MISMATCH_A_TO_B");
  });

  it("excludes required religion conflicts", () => {
    const { a, b } = pair();
    const strictA = {
      ...a,
      sections: {
        ...a.sections,
        preferences: {
          ...a.sections.preferences,
          religionImportance: "must" as const,
          religionPreference: "가톨릭",
        },
      },
    };
    expect(
      evaluatePairEligibility(strictA, b, context, "2026-07-28").reasons,
    ).toContain("RELIGION_REQUIRED_MISMATCH_A_TO_B");
  });

  it("enforces required regions and long-distance limits", () => {
    const { a, b } = pair();
    const distantB = {
      ...b,
      sections: {
        ...b.sections,
        basic: { ...b.sections.basic, region: "부산 해운대구" },
      },
    };
    const result = evaluatePairEligibility(a, distantB, context, "2026-07-28");
    expect(result.reasons).toContain("REGION_REQUIRED_MISMATCH_A_TO_B");
  });

  it("excludes incompatible relationship goals", () => {
    const { a, b } = pair();
    const marriageA = {
      ...a,
      sections: {
        ...a.sections,
        basic: {
          ...a.sections.basic,
          relationshipGoal: "marriage_minded" as const,
        },
      },
    };
    const notCasualB = {
      ...b,
      sections: {
        ...b.sections,
        basic: {
          ...b.sections.basic,
          relationshipGoal: "not_casual" as const,
        },
      },
    };
    expect(
      evaluatePairEligibility(marriageA, notCasualB, context, "2026-07-28")
        .reasons,
    ).toContain("RELATIONSHIP_GOAL_MISMATCH");
  });

  it("excludes blocked and previous pairs unless an explicit repeat override exists", () => {
    const { a, b } = pair();
    expect(
      evaluatePairEligibility(
        a,
        b,
        { blocked: true, previouslyIntroduced: true, repeatOverride: false },
        "2026-07-28",
      ).reasons,
    ).toEqual(
      expect.arrayContaining(["PAIR_BLOCKED", "PAIR_PREVIOUSLY_INTRODUCED"]),
    );
    expect(
      evaluatePairEligibility(
        a,
        b,
        { blocked: false, previouslyIntroduced: true, repeatOverride: true },
        "2026-07-28",
      ).reasons,
    ).not.toContain("PAIR_PREVIOUSLY_INTRODUCED");
  });

  it("excludes members with an active safety sanction", () => {
    const { a, b } = pair();
    expect(
      evaluatePairEligibility(
        { ...a, hasActiveSanction: true },
        b,
        context,
        "2026-07-28",
      ).reasons,
    ).toContain("ACTIVE_SANCTION_A");
    expect(
      evaluatePairEligibility(
        a,
        { ...b, hasActiveSanction: true },
        context,
        "2026-07-28",
      ).reasons,
    ).toContain("ACTIVE_SANCTION_B");
  });
});
