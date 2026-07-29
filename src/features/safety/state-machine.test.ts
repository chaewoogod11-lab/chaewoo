import { describe, expect, it } from "vitest";

import {
  expireSanction,
  reverseSanction,
  transitionModerationCase,
} from "./state-machine";

describe("moderation state machine", () => {
  it("supports triage, review, resolution, and explicit reopen", () => {
    expect(transitionModerationCase("new", "triaged")).toBe("triaged");
    expect(transitionModerationCase("triaged", "under_review")).toBe(
      "under_review",
    );
    expect(transitionModerationCase("under_review", "resolved")).toBe(
      "resolved",
    );
    expect(transitionModerationCase("resolved", "reopened")).toBe("reopened");
  });

  it("rejects unsafe shortcuts and silent original-state rewrites", () => {
    expect(() => transitionModerationCase("new", "resolved")).toThrow(
      "INVALID_MODERATION_TRANSITION",
    );
    expect(() => transitionModerationCase("dismissed", "triaged")).toThrow();
  });
});

describe("sanction state machine", () => {
  it("expires or reverses only active sanctions and remains idempotent", () => {
    expect(expireSanction("active")).toBe("expired");
    expect(expireSanction("expired")).toBe("expired");
    expect(reverseSanction("active")).toBe("reversed");
    expect(reverseSanction("reversed")).toBe("reversed");
    expect(() => reverseSanction("expired")).toThrow();
  });
});
