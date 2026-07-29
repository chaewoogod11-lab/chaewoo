import { z } from "zod";

import { moderationCaseStatuses } from "./state-machine";

export const reportCategories = [
  "profile_or_photo_mismatch",
  "lost_contact",
  "cancelled_meeting",
  "no_show",
  "harassment",
  "insult_or_threat",
  "unwanted_sexual_behavior",
  "money_request_or_scam",
  "impersonation",
  "privacy_violation",
  "off_platform_solicitation",
  "physical_threat_or_emergency",
  "other",
] as const;

const reportDetailsSchema = z.object({
  meetingDate: z.string().date().optional(),
  meetingApproximateTime: z.string().trim().max(100).optional(),
  cancellationNoticeProvided: z.boolean().optional(),
  cancellationNoticeTiming: z.string().trim().max(300).optional(),
  reporterAttemptedContact: z.boolean().optional(),
  explanation: z.string().trim().max(2000).optional(),
  mismatchFields: z
    .array(
      z.enum([
        "photo",
        "age",
        "school",
        "occupation",
        "smoking",
        "other",
      ]),
    )
    .max(6)
    .optional(),
});

export const memberReportSubmissionSchema = z
  .object({
    proposalId: z.string().uuid(),
    category: z.enum(reportCategories),
    description: z.string().trim().min(20).max(5000),
    occurredAt: z.coerce.date().optional(),
    contactOngoing: z.boolean().default(false),
    currentlyUnsafe: z.boolean().default(false),
    wantsBlock: z.boolean().default(false),
    wantsSupportContact: z.boolean().default(false),
    details: reportDetailsSchema.default({}),
  })
  .superRefine((value, context) => {
    if (
      value.category === "no_show" &&
      (!value.details.meetingDate ||
        value.details.cancellationNoticeProvided === undefined ||
        value.details.reporterAttemptedContact === undefined)
    ) {
      context.addIssue({
        code: "custom",
        message: "노쇼 신고에는 약속 날짜와 연락·취소 여부가 필요합니다.",
        path: ["details"],
      });
    }
    if (
      value.category === "profile_or_photo_mismatch" &&
      (!value.details.mismatchFields ||
        value.details.mismatchFields.length === 0)
    ) {
      context.addIssue({
        code: "custom",
        message: "프로필 불일치 항목을 하나 이상 선택해주세요.",
        path: ["details", "mismatchFields"],
      });
    }
  });

export const pairBlockSchema = z.object({
  proposalId: z.string().uuid(),
  sourceReferenceId: z.string().uuid().optional(),
});

export const moderationTransitionSchema = z.object({
  caseId: z.string().uuid(),
  toStatus: z.enum(moderationCaseStatuses),
  note: z.string().trim().min(10).max(3000),
  assignToUserId: z.string().min(1).optional(),
});

export const moderationNoteSchema = z.object({
  caseId: z.string().uuid(),
  note: z.string().trim().min(5).max(5000),
  memberVisible: z.boolean().default(false),
});

export const sanctionActions = [
  "warning",
  "matching_pause",
  "temporary_suspension",
  "permanent_ban",
  "profile_changes_required",
  "payment_or_support_review",
  "no_action",
] as const;

export const sanctionSchema = z
  .object({
    caseId: z.string().uuid().optional(),
    targetUserId: z.string().min(1),
    targetProfileId: z.string().uuid(),
    action: z.enum(sanctionActions),
    reason: z.string().trim().min(10).max(2000),
    expiresAt: z.coerce.date().optional(),
  })
  .superRefine((value, context) => {
    if (
      ["matching_pause", "temporary_suspension"].includes(value.action) &&
      (!value.expiresAt || value.expiresAt <= new Date())
    ) {
      context.addIssue({
        code: "custom",
        message: "임시 제재에는 미래의 종료 시간이 필요합니다.",
        path: ["expiresAt"],
      });
    }
    if (value.action === "permanent_ban" && value.expiresAt) {
      context.addIssue({
        code: "custom",
        message: "영구 이용 제한에는 종료 시간을 설정할 수 없습니다.",
        path: ["expiresAt"],
      });
    }
  });

export const sanctionReversalSchema = z.object({
  sanctionId: z.string().uuid(),
  reason: z.string().trim().min(10).max(2000),
});

export type MemberReportSubmission = z.infer<
  typeof memberReportSubmissionSchema
>;
