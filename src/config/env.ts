import "server-only";

import { z } from "zod";

const rawServerEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  APP_ENV: z.enum(["development", "staging", "production"]).default("development"),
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
  PRODUCT_SERVICE_NAME: z.string().trim().min(1).max(40).default("서비스명"),
  PRODUCT_MAIN_HEADLINE: z
    .string()
    .trim()
    .min(10)
    .max(120)
    .default("프로필을 등록해두세요. 소개는 저희가 할게요."),
  PRODUCT_SUPPORTING_HEADLINE: z
    .string()
    .trim()
    .min(10)
    .max(240)
    .default(
      "성향, 생활 방식, 연애관을 충분히 검토해 소개할 이유가 있는 한 사람을 알려드립니다.",
    ),
  PRODUCT_PRIMARY_CTA: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .default("무료로 프로필 등록하기"),
  PRODUCT_FEE_DISPLAY_TEXT: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .default("1인당 ₩5,000"),
  PRODUCT_OPERATOR_DISPLAY_NAME: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .default("서비스 운영팀"),
  PRODUCT_SUPPORT_CONTACT: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .default("운영 전 확정 필요"),
  PRODUCT_SHOW_LEGAL_REVIEW_WARNING: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  PROFILE_REQUIRED_PHOTO_COUNT: z.coerce.number().int().min(1).max(3).default(3),
  PROFILE_INTRODUCTION_MIN_LENGTH: z.coerce
    .number()
    .int()
    .min(40)
    .max(500)
    .default(80),
  PROFILE_INTRODUCTION_MAX_LENGTH: z.coerce
    .number()
    .int()
    .min(200)
    .max(2000)
    .default(1000),
  PROFILE_MINIMUM_MEMBER_AGE: z.coerce.number().int().min(19).max(80).default(19),
  PROFILE_ACTIVITY_REGIONS: z
    .string()
    .trim()
    .min(1)
    .default("서울,경기,인천"),
  PROFILE_RELATIONSHIP_GOALS: z
    .string()
    .trim()
    .min(1)
    .default("serious,slow_serious,not_casual,marriage_minded"),
  PROFILE_DISPLAY_SCHOOL: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  PROFILE_DISPLAY_COMPANY: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  PROFILE_DISPLAY_RELIGION: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  PROFILE_DISPLAY_HEIGHT: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  PROFILE_DISPLAY_MILITARY: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  PROPOSAL_MEMBER_REASON_MIN_LENGTH: z.coerce
    .number()
    .int()
    .min(80)
    .max(500)
    .default(120),
  PROPOSAL_SNAPSHOT_PHOTO_COUNT: z.coerce.number().int().min(1).max(3).default(3),
  MATCHING_CANDIDATE_MINIMUM_SCORE: z.coerce
    .number()
    .int()
    .min(0)
    .max(100)
    .default(55),
  MATCHING_SHARED_INTEREST_WEIGHT: z.coerce
    .number()
    .int()
    .min(0)
    .max(15)
    .default(5),
  PAYMENT_REFUND_POLICY_ID: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .default("phase4-full-refund-v1"),
  PROPOSAL_EXPIRY_HOURS: z.coerce.number().int().min(1).max(720).default(72),
  PROPOSAL_PHOTO_URL_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(30)
    .max(900)
    .default(300),
  PROPOSAL_EXTERNAL_NOTIFICATIONS_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  PHONE_OTP_EXTERNAL_DELIVERY_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  TOSS_PAYMENTS_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  EXTERNAL_NOTIFICATIONS_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  PRODUCTION_EVIDENCE_SCANNING_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  DATA_EXPORT_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  ACCOUNT_DELETION_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  SAFETY_EVIDENCE_UPLOAD_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  DEMO_MODE_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  DEMO_DATABASE_NAME: z.string().trim().min(1).max(80).optional(),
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
    if (parsed.data.APP_ENV !== "production") {
      throw new Error(
        "Invalid server configuration: APP_ENV must be production",
      );
    }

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

    if (parsed.data.DEMO_MODE_ENABLED) {
      throw new Error(
        "Invalid server configuration: founder demo is forbidden in production",
      );
    }

    if (
      parsed.data.SAFETY_EVIDENCE_UPLOAD_ENABLED &&
      (!parsed.data.PRODUCTION_EVIDENCE_SCANNING_ENABLED ||
        !parsed.data.EVIDENCE_SECURITY_PROCESSING_REQUIRED)
    ) {
      throw new Error(
        "Invalid server configuration: production evidence upload requires scanning",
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

  if (
    parsed.data.PROFILE_INTRODUCTION_MIN_LENGTH >
    parsed.data.PROFILE_INTRODUCTION_MAX_LENGTH
  ) {
    throw new Error(
      "Invalid server configuration: introduction minimum exceeds maximum",
    );
  }

  if (
    parsed.data.PROPOSAL_SNAPSHOT_PHOTO_COUNT >
    parsed.data.PROFILE_REQUIRED_PHOTO_COUNT
  ) {
    throw new Error(
      "Invalid server configuration: proposal photo count exceeds required profile photos",
    );
  }

  const configuredFee = String(parsed.data.INTRODUCTION_FEE_KRW);
  const formattedFee = parsed.data.INTRODUCTION_FEE_KRW.toLocaleString("ko-KR");
  if (
    !parsed.data.PRODUCT_FEE_DISPLAY_TEXT.includes(configuredFee) &&
    !parsed.data.PRODUCT_FEE_DISPLAY_TEXT.includes(formattedFee)
  ) {
    throw new Error(
      "Invalid server configuration: fee display text does not match introduction fee",
    );
  }

  if (parsed.data.DEMO_MODE_ENABLED) {
    const database = new URL(parsed.data.DATABASE_URL);
    const databaseName = database.pathname.slice(1);
    const safeLocalHost = ["localhost", "127.0.0.1", "::1"].includes(
      database.hostname,
    );
    if (
      parsed.data.APP_ENV !== "development" ||
      parsed.data.NODE_ENV === "production" ||
      !safeLocalHost ||
      !parsed.data.DEMO_DATABASE_NAME ||
      parsed.data.DEMO_DATABASE_NAME !== databaseName ||
      !/^matchmaking_demo(?:_[a-z0-9_]+)?$/.test(databaseName)
    ) {
      throw new Error(
        "Invalid server configuration: founder demo requires an approved local demo database",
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
