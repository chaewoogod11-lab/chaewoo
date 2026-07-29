import "server-only";

import { getServerEnv } from "@/config/env";

import { getConnectionConfig } from "../config";
import { FakePaymentProvider } from "./fake";
import { TossPaymentProvider } from "./toss";
import type { PaymentProvider } from "./types";

export function getPaymentProvider(): PaymentProvider {
  const env = getServerEnv();
  const config = getConnectionConfig();
  if (config.provider === "fake") {
    return new FakePaymentProvider({
      nodeEnv: env.NODE_ENV,
      enabled: config.fakeProviderEnabled,
    });
  }
  return new TossPaymentProvider(config.tossSecretKey ?? "");
}

export * from "./fake";
export * from "./types";
