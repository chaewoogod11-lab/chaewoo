import { z } from "zod";

export const founderReviewCategories = [
  "copy",
  "visual_design",
  "flow",
  "profile_question",
  "matching_rule",
  "privacy_notice",
  "payment",
  "admin_tool",
  "bug",
  "idea",
] as const;

export const founderReviewCategoryLabels = {
  copy: "문구",
  visual_design: "화면 디자인",
  flow: "사용 흐름",
  profile_question: "프로필 질문",
  matching_rule: "매칭 규칙",
  privacy_notice: "개인정보 안내",
  payment: "결제",
  admin_tool: "관리자 기능",
  bug: "오류",
  idea: "아이디어",
} as const;

export const founderReviewInputSchema = z.object({
  route: z.string().trim().startsWith("/").max(240),
  role: z.enum(["public", "member", "operator", "admin"]),
  scenario: z.string().trim().min(2).max(200),
  category: z.enum(founderReviewCategories),
  observation: z.string().trim().min(5).max(3000),
  desiredChange: z.string().trim().max(3000),
  priority: z.enum(["critical", "high", "medium", "low"]),
  screenshotReference: z.string().trim().max(500),
});

export const founderReviewStatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["open", "decided", "implemented", "deferred"]),
});
