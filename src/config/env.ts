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
  FEEDBACK_FIRST_CHECK_HOURS: z.coerce.number().int().min(1).max(8760).default(72),
  FEEDBACK_SECOND_CHECK_HOURS: z.coerce
    .number()
    .int()
    .min(1)
    .max(8760)
    .default(168),
  FEEDBACK_FINAL_CHECK_HOURS: z.coerce.number().int().min(1).max(8760).default(504),
  EVIDENCE_MAX_FILES: z.coerce.number().int().min(1).max(10).default(5),
  EVIDENCE_MAX_FILE_BYTES: z.coerce
    .number()
    .int()
    .min(1024)
    .max(20 * 1024 * 1024)
    .default(10 * 1024 * 1024),
  EVIDENCE_MAX_TOTAL_BYTES: z.coerce
    .number()
    .int()
    .min(1024)
    .max(50 * 1024 * 1024)
    .default(20 * 1024 * 1024),
  EVIDENCE_ACCESS_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(30)
    .max(900)
    .default(300),
  EVIDENCE_SECURITY_PROCESSING_REQUIRED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  EVIDENCE_MALWARE_SCANNER: z.enum(["disabled", "http"]).default("disabled"),
  EVIDENCE_MALWARE_SCAN_URL: z.string().url().optional(),
  EVIDENCE_MALWARE_SCAN_SECRET: z.string().min(16).optional(),
  DATA_DELETION_GRACE_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  DATA_EXPORT_EXPIRY_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  RETENTION_AUTH_DAYS: z.coerce.number().int().min(1).max(3650).default(30),
  RETENTION_PROFILE_DAYS: z.coerce.number().int().min(1).max(3650).default(30),
  RETENTION_FINANCIAL_DAYS: z.coerce
    .number()
    .int()
    .min(365)
    .max(3650)
    .default(1825),
  RETENTION_SAFETY_DAYS: z.coerce.number().int().min(365).max(3650).default(1095),
  RETENTION_AUDIT_DAYS: z.coerce.number().int().min(365).max(3650).default(1825),
  OPERATIONS_MAX_JOBS_PER_RUN: z.coerce.number().int().min(1).max(500).default(100),
  OPERATIONS_LOCK_TIMEOUT_MINUTES: z.coerce
    .number()
    .int()
    .min(1)
    .max(120)
    .default(15),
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

    if (
      parsed.data.EVIDENCE_SECURITY_PROCESSING_REQUIRED &&
      (parsed.data.EVIDENCE_MALWARE_SCANNER !== "http" ||
        !parsed.data.EVIDENCE_MALWARE_SCAN_URL ||
        !isHttpsUrl(parsed.data.EVIDENCE_MALWARE_SCAN_URL) ||
        !parsed.data.EVIDENCE_MALWARE_SCAN_SECRET)
    ) {
      throw new Error(
        "Invalid server configuration: mandatory evidence processing",
      );
    }
  }

  if (
    !(
      parsed.data.FEEDBACK_FIRST_CHECK_HOURS <
        parsed.data.FEEDBACK_SECOND_CHECK_HOURS &&
      parsed.data.FEEDBACK_SECOND_CHECK_HOURS <
        parsed.data.FEEDBACK_FINAL_CHECK_HOURS
    )
  ) {
    throw new Error(
      "Invalid server configuration: feedback checkpoints must be increasing",
    );
  }

  if (
    parsed.data.EVIDENCE_MAX_FILE_BYTES >
    parsed.data.EVIDENCE_MAX_TOTAL_BYTES
  ) {
    throw new Error(
      "Invalid server configuration: evidence file limit exceeds total limit",
    );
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
