import { describe, expect, it } from "vitest";

import { parseServerEnv } from "@/config/env";

const validDevelopmentEnv = {
  NODE_ENV: "development",
  DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/app",
  BETTER_AUTH_URL: "http://localhost:3000",
  BETTER_AUTH_SECRET: "a".repeat(32),
  BETTER_AUTH_TRUSTED_ORIGINS: "http://localhost:3000",
  SMS_WEBHOOK_URL: "http://localhost:9000/messages",
  SMS_WEBHOOK_SECRET: "b".repeat(16),
};

describe("server environment security", () => {
  it("parses an explicit development origin allowlist", () => {
    const parsed = parseServerEnv(validDevelopmentEnv);
    expect(parsed.trustedOrigins).toEqual(["http://localhost:3000"]);
  });

  it("requires HTTPS for every production boundary", () => {
    expect(() =>
      parseServerEnv({
        ...validDevelopmentEnv,
        NODE_ENV: "production",
        APP_ENV: "production",
      }),
    ).toThrow("HTTPS");
  });

  it("rejects localhost in production even over HTTPS", () => {
    expect(() =>
      parseServerEnv({
        ...validDevelopmentEnv,
        NODE_ENV: "production",
        APP_ENV: "production",
        BETTER_AUTH_URL: "https://localhost:3000",
        BETTER_AUTH_TRUSTED_ORIGINS: "https://localhost:3000",
        SMS_WEBHOOK_URL: "https://sms.example.com/messages",
      }),
    ).toThrow("localhost");
  });

  it("does not echo a malformed secret in configuration errors", () => {
    const secret = "do-not-echo";

    expect(() =>
      parseServerEnv({
        ...validDevelopmentEnv,
        BETTER_AUTH_SECRET: secret,
      }),
    ).toThrowError(
      expect.objectContaining({
        message: expect.not.stringContaining(secret),
      }),
    );
  });

  it("refuses to start the fake payment provider in production", () => {
    expect(() =>
      parseServerEnv({
        ...validDevelopmentEnv,
        NODE_ENV: "production",
        APP_ENV: "production",
        BETTER_AUTH_URL: "https://app.example.com",
        BETTER_AUTH_TRUSTED_ORIGINS: "https://app.example.com",
        SMS_WEBHOOK_URL: "https://sms.example.com/messages",
        PAYMENT_PUBLIC_BASE_URL: "https://app.example.com",
      }),
    ).toThrow("fake payment provider");
  });

  it("requires production Toss secrets and an HTTPS callback origin", () => {
    expect(() =>
      parseServerEnv({
        ...validDevelopmentEnv,
        NODE_ENV: "production",
        APP_ENV: "production",
        BETTER_AUTH_URL: "https://app.example.com",
        BETTER_AUTH_TRUSTED_ORIGINS: "https://app.example.com",
        SMS_WEBHOOK_URL: "https://sms.example.com/messages",
        PAYMENT_PROVIDER: "toss",
        TOSS_PAYMENTS_ENABLED: "true",
      }),
    ).toThrow("production payment configuration");
  });
});
