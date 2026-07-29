import { z } from "zod";

const contactPatterns = [
  /\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b/,
  /\+?\d[\d\s-]{8,}\d/,
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i,
  /https?:\/\//i,
  /(?:instagram|인스타|카카오톡|카톡|telegram|텔레그램|오픈채팅|sns)/i,
  /@[a-z0-9._-]{2,}/i,
];

export function containsContactInformation(value: string): boolean {
  return contactPatterns.some((pattern) => pattern.test(value));
}

function sentenceCount(value: string): number {
  return value
    .split(/[.!?。]\s*|\n+/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 10).length;
}

export function createMemberFacingReasonSchema(minimumLength = 120) {
  return z
    .string()
    .trim()
    .min(
      minimumLength,
      `소개 이유는 구체적으로 ${minimumLength}자 이상 작성해주세요.`,
    )
    .max(2000)
    .superRefine((value, context) => {
    if (sentenceCount(value) < 3) {
      context.addIssue({
        code: "custom",
        message: "소개 이유는 서로 다른 근거를 담은 세 문장 이상이어야 합니다.",
      });
    }
    if (containsContactInformation(value)) {
      context.addIssue({
        code: "custom",
        message: "소개 이유에 연락처, 링크 또는 SNS 정보를 넣을 수 없습니다.",
      });
    }
    if (/(내부\s*메모|운영자\s*메모|관리자|점수|퍼센트|%)/i.test(value)) {
      context.addIssue({
        code: "custom",
        message: "내부 메모나 점수 표현은 회원 안내에 포함할 수 없습니다.",
      });
    }
    });
}

export const memberFacingReasonSchema = createMemberFacingReasonSchema();

export function createDraftProposalSchema(minimumReasonLength = 120) {
  const reasonSchema = createMemberFacingReasonSchema(minimumReasonLength);
  return z
    .object({
    memberAProfileId: z.string().uuid(),
    memberBProfileId: z.string().uuid(),
    internalRationale: z.string().trim().min(20).max(3000),
      memberAReason: reasonSchema,
      memberBReason: reasonSchema,
    internalNotes: z.string().trim().max(3000),
    repeatOverrideReason: z.string().trim().max(1000),
    })
    .superRefine((value, context) => {
    if (value.memberAProfileId === value.memberBProfileId) {
      context.addIssue({
        code: "custom",
        path: ["memberBProfileId"],
        message: "서로 다른 회원을 선택해주세요.",
      });
    }
    const normalizedInternal = value.internalRationale.toLowerCase();
    if (
      normalizedInternal.length >= 20 &&
      (value.memberAReason.toLowerCase().includes(normalizedInternal) ||
        value.memberBReason.toLowerCase().includes(normalizedInternal))
    ) {
      context.addIssue({
        code: "custom",
        message: "내부 판단을 회원 안내에 그대로 복사할 수 없습니다.",
      });
    }
    });
}

export const draftProposalSchema = createDraftProposalSchema();

export const proposalResponseSchema = z.object({
  proposalId: z.string().uuid(),
  response: z.enum(["accepted", "declined"]),
});

export const proposalCancellationSchema = z.object({
  proposalId: z.string().uuid(),
  reason: z.string().trim().min(10).max(1000),
});

export const candidateExclusionSchema = z.object({
  baseProfileId: z.string().uuid(),
  candidateProfileId: z.string().uuid(),
  note: z.string().trim().max(1000),
});

export const proposalResetSchema = z.object({
  proposalId: z.string().uuid(),
  reason: z.string().trim().min(10).max(1000),
});
