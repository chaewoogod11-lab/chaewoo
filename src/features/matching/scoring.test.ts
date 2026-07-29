import { describe, expect, it } from "vitest";

import { calculateCompatibility } from "./scoring";
import { matchingProfile } from "./test-fixtures";

describe("bilateral compatibility assistance", () => {
  it("reports both directions and ranks by the lower directional score", () => {
    const a = matchingProfile({ profileId: "a", userId: "user-a" });
    const b = matchingProfile({
      profileId: "b",
      userId: "user-b",
      gender: "man",
      desiredGender: "woman",
      birthDate: "1993-02-10",
      sections: {
        ...a.sections,
        basic: {
          ...a.sections.basic,
          nickname: "후보회원",
          smoking: "sometimes",
        },
        preferences: {
          ...a.sections.preferences,
          traits: ["적극적", "외향적"],
        },
      },
    });
    const result = calculateCompatibility(a, b, {
      blocked: false,
      previouslyIntroduced: false,
      repeatOverride: false,
    });
    expect(result.aToB.total).toBeTypeOf("number");
    expect(result.bToA.total).toBeTypeOf("number");
    expect(result.mutualMinimum).toBe(
      Math.min(result.aToB.total, result.bToA.total),
    );
    expect(result).toHaveProperty("importantConflicts");
    expect(result).toHaveProperty("sharedTraits");
  });
});
