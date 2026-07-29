import { describe, expect, it } from "vitest";

import { parseServerEnv } from "./env";
import { buildProductConfig } from "./product";

const baseEnvironment = {
  NODE_ENV: "development",
  APP_ENV: "development",
  DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/app",
  BETTER_AUTH_URL: "http://localhost:3000",
  BETTER_AUTH_SECRET: "a".repeat(32),
  BETTER_AUTH_TRUSTED_ORIGINS: "http://localhost:3000",
  SMS_WEBHOOK_URL: "http://localhost:9000/messages",
  SMS_WEBHOOK_SECRET: "b".repeat(16),
};

describe("product configuration", () => {
  it("centralizes mutable product rules with normalized matching weights", () => {
    const config = buildProductConfig(
      parseServerEnv({
        ...baseEnvironment,
        PRODUCT_SERVICE_NAME: "가상 소개 서비스",
        PROFILE_REQUIRED_PHOTO_COUNT: "2",
        PROPOSAL_SNAPSHOT_PHOTO_COUNT: "2",
        MATCHING_SHARED_INTEREST_WEIGHT: "8",
        INTRODUCTION_FEE_KRW: "7000",
        PRODUCT_FEE_DISPLAY_TEXT: "1인당 ₩7,000",
      }),
    );

    expect(config.branding.serviceName).toBe("가상 소개 서비스");
    expect(config.profile.requiredPhotoCount).toBe(2);
    expect(config.payments.feeKrw).toBe(7000);
    expect(config.matching.softWeights.sharedInterests).toBe(8);
    expect(
      Object.values(config.matching.softWeights).reduce(
        (total, value) => total + value,
        0,
      ),
    ).toBe(100);
  });

  it("rejects contradictory profile and proposal photo counts", () => {
    expect(() =>
      parseServerEnv({
        ...baseEnvironment,
        PROFILE_REQUIRED_PHOTO_COUNT: "1",
        PROPOSAL_SNAPSHOT_PHOTO_COUNT: "2",
      }),
    ).toThrow("proposal photo count exceeds");
  });

  it("keeps demo mode disabled unless the exact local database is approved", () => {
    expect(() =>
      parseServerEnv({
        ...baseEnvironment,
        DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/app",
        DEMO_MODE_ENABLED: "true",
        DEMO_DATABASE_NAME: "matchmaking_demo",
      }),
    ).toThrow("approved local demo database");
  });

  it("rejects fee copy that disagrees with the charged amount", () => {
    expect(() =>
      parseServerEnv({
        ...baseEnvironment,
        INTRODUCTION_FEE_KRW: "7000",
        PRODUCT_FEE_DISPLAY_TEXT: "1인당 ₩5,000",
      }),
    ).toThrow("fee display text");
  });
});
