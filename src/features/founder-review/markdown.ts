import { founderReviewCategoryLabels } from "./validation";

export type FounderReviewExportItem = {
  route: string;
  role: string;
  scenario: string;
  category: keyof typeof founderReviewCategoryLabels;
  observation: string;
  desiredChange: string;
  priority: "critical" | "high" | "medium" | "low";
  screenshotReference: string;
  status: string;
  createdAt: Date;
};

const priorityLabels = {
  critical: "긴급",
  high: "높음",
  medium: "보통",
  low: "낮음",
} as const;

export function buildFounderFeedbackMarkdown(
  items: FounderReviewExportItem[],
): string {
  const lines = [
    "# FOUNDER FEEDBACK",
    "",
    "> 개발 데모에서 기록한 제품 검토 메모입니다. 실제 회원 데이터나 비밀정보를 포함하지 마세요.",
    "",
  ];
  for (const priority of ["critical", "high", "medium", "low"] as const) {
    const group = items.filter((item) => item.priority === priority);
    lines.push(`## 우선순위: ${priorityLabels[priority]}`, "");
    if (group.length === 0) {
      lines.push("- 기록 없음", "");
      continue;
    }
    for (const item of group) {
      lines.push(
        `### ${founderReviewCategoryLabels[item.category]} · ${item.route}`,
        "",
        `- 역할: ${item.role}`,
        `- 시나리오: ${item.scenario}`,
        `- 상태: ${item.status}`,
        `- 관찰: ${item.observation}`,
        `- 원하는 변경: ${item.desiredChange || "미정"}`,
        `- 화면 참고: ${item.screenshotReference || "없음"}`,
        `- 기록일: ${item.createdAt.toISOString()}`,
        "",
      );
    }
  }
  return `${lines.join("\n").trim()}\n`;
}
