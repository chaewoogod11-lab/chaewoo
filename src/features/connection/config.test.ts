import { describe, expect, it } from "vitest";

import { parseServerEnv } from "@/config/env";

import { buildConnectionConfig } from "./config";

const base = {
  NODE_ENV: "development",
  DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/app",
  BETTER_AUTH_URL: "http://localhost:3000",
  BETTER_AUTH_SECRET: "a".repeat(32),
  BETTER_AUTH_TRUSTED_ORIGINS: "http://localhost:3000",
  SMS_WEBHOOK_URL: "http://localhost:9000/messages",
  SMS_WEBHOOK_SECRET: "b".repeat(16),
};

describe("connection payment configuration", () => {
  it("requires an explicit switch for the fake provider", () => {
    expect(() => buildConnectionConfig(parseServerEnv(base))).toThrow(
      "FAKE_PAYMENT_PROVIDER_DISABLED",
    );
  });

  it("builds an explicit development fake-provider configuration", () => {
    const config = buildConnectionConfig(
      parseServerEnv({
        ...base,
        APP_ENV: "development",
        DATABASE_URL:
          "postgresql://postgres:postgres@localhost:5432/matchmaking_demo",
        DEMO_MODE_ENABLED: "true",
        DEMO_DATABASE_NAME: "matchmaking_demo",
        PAYMENT_FAKE_PROVIDER_ENABLED: "true",
      }),
    );
    expect(config).toMatchObject({
      provider: "fake",
      feeKrw: 5000,
      paymentExpiryHours: 48,
      publicBaseUrl: "http://localhost:3000",
    });
  });

  it("requires both Toss keys", () => {
    expect(() =>
      buildConnectionConfig(
        parseServerEnv({
          ...base,
          PAYMENT_PROVIDER: "toss",
          TOSS_PAYMENTS_ENABLED: "true",
          TOSS_CLIENT_KEY: "test_client",
        }),
      ),
    ).toThrow("TOSS_PAYMENT_CONFIGURATION_MISSING");
  });
});
