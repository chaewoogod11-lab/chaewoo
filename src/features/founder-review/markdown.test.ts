import { describe, expect, it } from "vitest";

import { buildFounderFeedbackMarkdown } from "./markdown";

describe("founder feedback markdown", () => {
  it("groups review notes without adding application data", () => {
    const markdown = buildFounderFeedbackMarkdown([
      {
        route: "/introductions",
        role: "member",
        scenario: "소개 확인",
        category: "copy",
        observation: "상태 문구가 어렵습니다.",
        desiredChange: "더 짧은 문구",
        priority: "high",
        screenshotReference: "shot-01",
        status: "open",
        createdAt: new Date("2026-07-29T00:00:00Z"),
      },
    ]);
    expect(markdown).toContain("우선순위: 높음");
    expect(markdown).toContain("문구 · /introductions");
    expect(markdown).not.toContain("password");
  });
});
