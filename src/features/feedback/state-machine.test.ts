import { describe, expect, it } from "vitest";

import { transitionFeedbackRequest } from "./state-machine";

describe("feedback request state machine", () => {
  it("allows pending requests to be completed or skipped", () => {
    expect(transitionFeedbackRequest("pending", "submit")).toBe("completed");
    expect(transitionFeedbackRequest("pending", "skip")).toBe("skipped");
  });

  it("allows revisions only after completion", () => {
    expect(transitionFeedbackRequest("completed", "revise")).toBe("completed");
    expect(() => transitionFeedbackRequest("pending", "revise")).toThrow(
      "INVALID_FEEDBACK_TRANSITION",
    );
  });

  it("does not reopen skipped or completed requests implicitly", () => {
    expect(() => transitionFeedbackRequest("skipped", "submit")).toThrow();
    expect(() => transitionFeedbackRequest("completed", "skip")).toThrow();
  });
});
