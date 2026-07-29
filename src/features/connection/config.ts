import "server-only";

import { getServerEnv, type ServerEnv } from "@/config/env";

import type { PaymentProviderKind } from "./types";

export type ConnectionConfig = {
  provider: PaymentProviderKind;
  fakeProviderEnabled: boolean;
  feeKrw: number;
  paymentExpiryHours: number;
  publicBaseUrl: string;
  tossClientKey: string | undefined;
  tossSecretKey: string | undefined;
  tossWebhookEnabled: boolean;
};

export function buildConnectionConfig(env: ServerEnv): ConnectionConfig {
  if (
    env.PAYMENT_PROVIDER === "fake" &&
    (env.NODE_ENV === "production" ||
      !env.PAYMENT_FAKE_PROVIDER_ENABLED ||
      (env.NODE_ENV !== "test" && !env.DEMO_MODE_ENABLED))
  ) {
    throw new Error("FAKE_PAYMENT_PROVIDER_DISABLED");
  }

  if (
    env.PAYMENT_PROVIDER === "toss" &&
    (!env.TOSS_PAYMENTS_ENABLED ||
      !env.TOSS_CLIENT_KEY ||
      !env.TOSS_SECRET_KEY)
  ) {
    throw new Error("TOSS_PAYMENT_CONFIGURATION_MISSING");
  }

  const publicBaseUrl =
    env.PAYMENT_PUBLIC_BASE_URL ?? env.BETTER_AUTH_URL;
  if (
    env.NODE_ENV === "production" &&
    new URL(publicBaseUrl).protocol !== "https:"
  ) {
    throw new Error("PAYMENT_PUBLIC_BASE_URL_HTTPS_REQUIRED");
  }

  return {
    provider: env.PAYMENT_PROVIDER,
    fakeProviderEnabled: env.PAYMENT_FAKE_PROVIDER_ENABLED,
    feeKrw: env.INTRODUCTION_FEE_KRW,
    paymentExpiryHours: env.CONNECTION_PAYMENT_EXPIRY_HOURS,
    publicBaseUrl,
    tossClientKey: env.TOSS_CLIENT_KEY,
    tossSecretKey: env.TOSS_SECRET_KEY,
    tossWebhookEnabled: env.TOSS_WEBHOOK_ENABLED,
  };
}

export function getConnectionConfig(): ConnectionConfig {
  return buildConnectionConfig(getServerEnv());
}
