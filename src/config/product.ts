import "server-only";

import { getServerEnv, type ServerEnv } from "./env";
import {
  buildSoftWeights,
  HARD_MATCHING_RULES,
  RELATIONSHIP_GOAL_COMPATIBILITY,
  RELATIONSHIP_GOAL_KEYS,
  SNAPSHOT_FIELDS,
  type RelationshipGoal,
  type SoftWeightKey,
} from "./product-policy";

export const PROFILE_SECTION_KEYS = [
  "basic",
  "photos",
  "lifestyle",
  "personality",
  "relationship",
  "preferences",
  "introduction",
] as const;

export type ProductFeatureFlags = {
  phoneOtpExternalDelivery: boolean;
  tossPayments: boolean;
  externalNotifications: boolean;
  productionEvidenceScanning: boolean;
  dataExport: boolean;
  accountDeletion: boolean;
  safetyEvidenceUpload: boolean;
  founderDemo: boolean;
};

export type ProductConfig = {
  environment: "development" | "staging" | "production";
  branding: {
    serviceName: string;
    mainHeadline: string;
    supportingHeadline: string;
    primaryCta: string;
    feeDisplayText: string;
    operatorDisplayName: string;
    supportContact: string;
    showLegalReviewWarning: boolean;
  };
  profile: {
    requiredPhotoCount: number;
    introductionLength: { min: number; max: number };
    requiredSections: readonly (typeof PROFILE_SECTION_KEYS)[number][];
    optionalSections: readonly string[];
    activityRegions: readonly string[];
    relationshipGoals: readonly RelationshipGoal[];
    minimumMemberAge: number;
    displayFields: Readonly<
      Record<"school" | "company" | "religion" | "height" | "military", boolean>
    >;
  };
  introduction: {
    expirationHours: number;
    oneActiveProposalPerMember: true;
    repeatIntroductionPolicy: "admin_reason_required";
    minimumMemberReasonLength: number;
    visibleSnapshotFields: typeof SNAPSHOT_FIELDS;
    photoCount: number;
  };
  matching: {
    hardRules: typeof HARD_MATCHING_RULES;
    softWeights: Readonly<Record<SoftWeightKey, number>>;
    directionalWeights: { aToB: 50; bToA: 50 };
    rankByMutualMinimum: true;
    candidateMinimumScore: number;
    relationshipGoalCompatibility: typeof RELATIONSHIP_GOAL_COMPATIBILITY;
  };
  payments: {
    feeKrw: number;
    feeDisplayText: string;
    deadlineHours: number;
    refundPolicyId: string;
    currency: "KRW";
  };
  operations: {
    feedbackCheckpointHours: readonly [number, number, number];
    deletionGraceDays: number;
    evidence: {
      maxFiles: number;
      maxFileBytes: number;
      maxTotalBytes: number;
      accessTtlSeconds: number;
    };
    exportExpiryHours: number;
    workerBatchSize: number;
  };
  features: ProductFeatureFlags;
};

function csv(value: string): string[] {
  return [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))];
}

function parseRelationshipGoals(value: string): RelationshipGoal[] {
  const values = csv(value);
  if (
    values.length === 0 ||
    values.some(
      (item) => !RELATIONSHIP_GOAL_KEYS.includes(item as RelationshipGoal),
    )
  ) {
    throw new Error("Invalid product configuration: relationship goals");
  }
  return values as RelationshipGoal[];
}

export function buildProductConfig(env: ServerEnv): ProductConfig {
  const softWeights = buildSoftWeights(env.MATCHING_SHARED_INTEREST_WEIGHT);

  const founderDemo =
    env.DEMO_MODE_ENABLED &&
    env.APP_ENV === "development" &&
    env.NODE_ENV !== "production";

  return {
    environment: env.APP_ENV,
    branding: {
      serviceName: env.PRODUCT_SERVICE_NAME,
      mainHeadline: env.PRODUCT_MAIN_HEADLINE,
      supportingHeadline: env.PRODUCT_SUPPORTING_HEADLINE,
      primaryCta: env.PRODUCT_PRIMARY_CTA,
      feeDisplayText: env.PRODUCT_FEE_DISPLAY_TEXT,
      operatorDisplayName: env.PRODUCT_OPERATOR_DISPLAY_NAME,
      supportContact: env.PRODUCT_SUPPORT_CONTACT,
      showLegalReviewWarning: env.PRODUCT_SHOW_LEGAL_REVIEW_WARNING,
    },
    profile: {
      requiredPhotoCount: env.PROFILE_REQUIRED_PHOTO_COUNT,
      introductionLength: {
        min: env.PROFILE_INTRODUCTION_MIN_LENGTH,
        max: env.PROFILE_INTRODUCTION_MAX_LENGTH,
      },
      requiredSections: PROFILE_SECTION_KEYS,
      optionalSections: [],
      activityRegions: csv(env.PROFILE_ACTIVITY_REGIONS),
      relationshipGoals: parseRelationshipGoals(env.PROFILE_RELATIONSHIP_GOALS),
      minimumMemberAge: env.PROFILE_MINIMUM_MEMBER_AGE,
      displayFields: {
        school: env.PROFILE_DISPLAY_SCHOOL,
        company: env.PROFILE_DISPLAY_COMPANY,
        religion: env.PROFILE_DISPLAY_RELIGION,
        height: env.PROFILE_DISPLAY_HEIGHT,
        military: env.PROFILE_DISPLAY_MILITARY,
      },
    },
    introduction: {
      expirationHours: env.PROPOSAL_EXPIRY_HOURS,
      oneActiveProposalPerMember: true,
      repeatIntroductionPolicy: "admin_reason_required",
      minimumMemberReasonLength: env.PROPOSAL_MEMBER_REASON_MIN_LENGTH,
      visibleSnapshotFields: SNAPSHOT_FIELDS,
      photoCount: env.PROPOSAL_SNAPSHOT_PHOTO_COUNT,
    },
    matching: {
      hardRules: HARD_MATCHING_RULES,
      softWeights,
      directionalWeights: { aToB: 50, bToA: 50 },
      rankByMutualMinimum: true,
      candidateMinimumScore: env.MATCHING_CANDIDATE_MINIMUM_SCORE,
      relationshipGoalCompatibility: RELATIONSHIP_GOAL_COMPATIBILITY,
    },
    payments: {
      feeKrw: env.INTRODUCTION_FEE_KRW,
      feeDisplayText: env.PRODUCT_FEE_DISPLAY_TEXT,
      deadlineHours: env.CONNECTION_PAYMENT_EXPIRY_HOURS,
      refundPolicyId: env.PAYMENT_REFUND_POLICY_ID,
      currency: "KRW",
    },
    operations: {
      feedbackCheckpointHours: [
        env.FEEDBACK_FIRST_CHECK_HOURS,
        env.FEEDBACK_SECOND_CHECK_HOURS,
        env.FEEDBACK_FINAL_CHECK_HOURS,
      ],
      deletionGraceDays: env.DATA_DELETION_GRACE_DAYS,
      evidence: {
        maxFiles: env.EVIDENCE_MAX_FILES,
        maxFileBytes: env.EVIDENCE_MAX_FILE_BYTES,
        maxTotalBytes: env.EVIDENCE_MAX_TOTAL_BYTES,
        accessTtlSeconds: env.EVIDENCE_ACCESS_TTL_SECONDS,
      },
      exportExpiryHours: env.DATA_EXPORT_EXPIRY_HOURS,
      workerBatchSize: env.OPERATIONS_MAX_JOBS_PER_RUN,
    },
    features: {
      phoneOtpExternalDelivery: env.PHONE_OTP_EXTERNAL_DELIVERY_ENABLED,
      tossPayments: env.TOSS_PAYMENTS_ENABLED,
      externalNotifications: env.EXTERNAL_NOTIFICATIONS_ENABLED,
      productionEvidenceScanning:
        env.PRODUCTION_EVIDENCE_SCANNING_ENABLED,
      dataExport: env.DATA_EXPORT_ENABLED,
      accountDeletion: env.ACCOUNT_DELETION_ENABLED,
      safetyEvidenceUpload: env.SAFETY_EVIDENCE_UPLOAD_ENABLED,
      founderDemo,
    },
  };
}

export function getProductConfig(): ProductConfig {
  return buildProductConfig(getServerEnv());
}

export function requireEnabledFeature(
  flag: keyof ProductFeatureFlags,
): void {
  if (!getProductConfig().features[flag]) {
    throw new Error(`FEATURE_DISABLED:${flag}`);
  }
}
