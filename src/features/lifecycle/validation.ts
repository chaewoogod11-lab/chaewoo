import { z } from "zod";

export const deletionRequestSchema = z.object({
  reason: z.string().trim().max(1000).optional(),
  confirmation: z.literal("계정 삭제를 요청합니다"),
});

export const exportRequestSchema = z.object({
  confirmation: z.literal("내 데이터 내보내기"),
});
