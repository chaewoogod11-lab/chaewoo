import "server-only";

import { z } from "zod";

const rawServerEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATABASE_URL: z.string().url(),
  BETTER_AUTH_URL: z.string().url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_TRUSTED_ORIGINS: z.string().min(1),
  SMS_WEBHOOK_URL: z.string().url(),
  SMS_WEBHOOK_SECRET: z.string().min(16),
  AUTH_IP_HEADER: z.string().trim().min(1).optional(),
  PAYMENT_PROVIDER: z.enum(["fake", "toss"]).default("fake"),
  PAYMENT_FAKE_PROVIDER_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  INTRODUCTION_FEE_KRW: z.coerce.number().int().positive().default(5000),
  CONNECTION_PAYMENT_EXPIRY_HOURS: z.coerce
    .number()
    .int()
    .min(1)
    .max(720)
    .default(48),
  PAYMENT_PUBLIC_BASE_URL: z.string().url().optional(),
  TOSS_CLIENT_KEY: z.string().trim().min(1).optional(),
  TOSS_SECRET_KEY: z.string().trim().min(1).optional(),
  TOSS_WEBHOOK_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
});

export type ServerEnv = z.infer<typeof rawServerEnvSchema> & {
  trustedOrigins: string[];
};

function isHttpsUrl(value: string): boolean {
  return new URL(value).protocol === "https:";
}

export function parseServerEnv(
  values: Record<string, string | undefined>,
): ServerEnv {
  const parsed = rawServerEnvSchema.safeParse(values);

  if (!parsed.success) {
    const fields = parsed.error.issues
      .map((issue) => issue.path.join("."))
      .filter(Boolean)
      .join(", ");
    throw new Error(`Invalid server configuration: ${fields}`);
  }

  const trustedOrigins = parsed.data.BETTER_AUTH_TRUSTED_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (trustedOrigins.length === 0) {
    throw new Error("Invalid server configuration: trusted origins");
  }

  for (const origin of trustedOrigins) {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.pathname !== "/" || parsedOrigin.search || parsedOrigin.hash) {
      throw new Error(
        "Invalid server configuration: trusted origins must be origins only",
      );
    }
  }

  if (parsed.data.NODE_ENV === "production") {
    const insecureOrigin = trustedOrigins.some(
      (origin) => !isHttpsUrl(origin),
    );

    if (
      !isHttpsUrl(parsed.data.BETTER_AUTH_URL) ||
      !isHttpsUrl(parsed.data.SMS_WEBHOOK_URL) ||
      insecureOrigin
    ) {
      throw new Error(
        "Invalid server configuration: production URLs must use HTTPS",
      );
    }

    if (
      trustedOrigins.some((origin) =>
        ["localhost", "127.0.0.1", "::1"].includes(new URL(origin).hostname),
      )
    ) {
      throw new Error(
        "Invalid server configuration: localhost cannot be trusted in production",
      );
    }

    if (parsed.data.PAYMENT_PROVIDER === "fake") {
      throw new Error(
        "Invalid server configuration: fake payment provider is forbidden in production",
      );
    }

    if (
      !parsed.data.PAYMENT_PUBLIC_BASE_URL ||
      !isHttpsUrl(parsed.data.PAYMENT_PUBLIC_BASE_URL) ||
      !parsed.data.TOSS_CLIENT_KEY ||
      !parsed.data.TOSS_SECRET_KEY
    ) {
      throw new Error(
        "Invalid server configuration: production payment configuration",
      );
    }
  }

  return {
    ...parsed.data,
    trustedOrigins,
  };
}

let cachedEnv: ServerEnv | undefined;

export function getServerEnv(): ServerEnv {
  cachedEnv ??= parseServerEnv(process.env);
  return cachedEnv;
}
