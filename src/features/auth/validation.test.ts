import { describe, expect, it } from "vitest";

import {
  ageOnDate,
  isAtLeastMinimumAge,
  isValidDateOnly,
  normalizeKoreanMobileNumber,
  passwordSchema,
  registrationSchema,
} from "@/features/auth/validation";

describe("Korean mobile normalization", () => {
  it.each([
    ["010-1234-5678", "+821012345678"],
    ["010 1234 5678", "+821012345678"],
    ["+82 10 1234 5678", "+821012345678"],
  ])("normalizes %s to E.164", (input, expected) => {
    expect(normalizeKoreanMobileNumber(input)).toBe(expected);
  });

  it.each(["02-1234-5678", "+1 415 555 2671", "010-123-456"])(
    "rejects non-Korean-mobile input %s",
    (input) => {
      expect(normalizeKoreanMobileNumber(input)).toBeNull();
    },
  );
});

describe("adult age validation", () => {
  it("accepts the exact nineteenth birthday", () => {
    expect(ageOnDate("2007-07-27", "2026-07-27")).toBe(19);
    expect(isAtLeastMinimumAge("2007-07-27", "2026-07-27")).toBe(true);
  });

  it("rejects the day before the nineteenth birthday", () => {
    expect(ageOnDate("2007-07-28", "2026-07-27")).toBe(18);
    expect(isAtLeastMinimumAge("2007-07-28", "2026-07-27")).toBe(false);
  });

  it.each(["", "2026-02-29", "2000-13-01", "2000-00-10", "2000-01-00"])(
    "rejects invalid date-only value %s",
    (value) => {
      expect(isValidDateOnly(value)).toBe(false);
    },
  );
});

describe("registration boundary", () => {
  const validRegistration = {
    name: "김채우",
    email: " MEMBER@EXAMPLE.COM ",
    password: "기억하기 쉬운 매우 긴 비밀번호 문장입니다",
    phoneNumber: "010-1234-5678",
    birthDate: "2000-01-01",
    gender: "woman",
    desiredGender: "man",
    activityRegion: "서울 마포구",
    affiliation: "예시 회사",
    occupation: "기획",
    adultConfirmed: true,
    termsAccepted: true,
    privacyAccepted: true,
    marketingConsent: false,
  } as const;

  it("normalizes trusted registration fields", () => {
    const parsed = registrationSchema.parse(validRegistration);

    expect(parsed.email).toBe("member@example.com");
    expect(parsed.phoneNumber).toBe("+821012345678");
  });

  it.each(["adultConfirmed", "termsAccepted", "privacyAccepted"] as const)(
    "requires %s",
    (field) => {
      const parsed = registrationSchema.safeParse({
        ...validRegistration,
        [field]: false,
      });

      expect(parsed.success).toBe(false);
    },
  );

  it("rejects a password shorter than 15 characters", () => {
    expect(passwordSchema.safeParse("short-password").success).toBe(false);
  });

  it("rejects a password longer than 128 characters", () => {
    expect(passwordSchema.safeParse("가".repeat(129)).success).toBe(false);
  });
});
