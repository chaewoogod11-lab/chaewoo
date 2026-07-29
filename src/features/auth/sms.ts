import "server-only";

import { randomUUID } from "node:crypto";

import { getServerEnv } from "@/config/env";
import { normalizeKoreanMobileNumber } from "@/features/auth/validation";

export type SmsPurpose = "phone-verification" | "password-reset";

export type SmsWebhookConfig = {
  nodeEnv: "development" | "test" | "production";
  url: string;
  secret: string;
};

type SmsPayload = {
  phoneNumber: string;
  code: string;
  purpose: SmsPurpose;
};

export function assertSecureSmsWebhook(config: SmsWebhookConfig): void {
  const url = new URL(config.url);

  if (config.nodeEnv === "production" && url.protocol !== "https:") {
    throw new Error("The production SMS webhook must use HTTPS");
  }

  if (config.secret.length < 16) {
    throw new Error("The SMS webhook secret is too short");
  }
}

export async function deliverOtpSms(
  payload: SmsPayload,
  config: SmsWebhookConfig,
  fetchImplementation: typeof fetch = fetch,
): Promise<void> {
  assertSecureSmsWebhook(config);

  const normalizedPhoneNumber = normalizeKoreanMobileNumber(
    payload.phoneNumber,
  );

  if (!normalizedPhoneNumber || !/^\d{6}$/.test(payload.code)) {
    throw new Error("Invalid OTP delivery payload");
  }

  const response = await fetchImplementation(config.url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${config.secret}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      idempotencyKey: randomUUID(),
      to: normalizedPhoneNumber,
      template: payload.purpose,
      variables: {
        code: payload.code,
      },
    }),
    signal: AbortSignal.timeout(5_000),
  });

  if (!response.ok) {
    throw new Error(`SMS provider request failed with status ${response.status}`);
  }
}

export async function sendOtpSms(payload: SmsPayload): Promise<void> {
  const env = getServerEnv();

  if (!env.PHONE_OTP_EXTERNAL_DELIVERY_ENABLED) {
    if (env.DEMO_MODE_ENABLED) {
      const { recordDemoOtpDelivery } = await import(
        "@/features/demo/repository"
      );
      await recordDemoOtpDelivery(payload);
      return;
    }
    throw new Error("OTP_EXTERNAL_DELIVERY_DISABLED");
  }

  await deliverOtpSms(payload, {
    nodeEnv: env.NODE_ENV,
    url: env.SMS_WEBHOOK_URL,
    secret: env.SMS_WEBHOOK_SECRET,
  });
}
