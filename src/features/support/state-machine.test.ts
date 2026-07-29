import { describe, expect, it } from "vitest";

import { transitionSupportRequest } from "./state-machine";

describe("support request state machine", () => {
  it("separates waiting, resolution, and closure", () => {
    expect(transitionSupportRequest("submitted", "in_review")).toBe(
      "in_review",
    );
    expect(transitionSupportRequest("in_review", "waiting_for_member")).toBe(
      "waiting_for_member",
    );
    expect(transitionSupportRequest("waiting_for_member", "resolved")).toBe(
      "resolved",
    );
  });

  it("does not reopen a closed request", () => {
    expect(() => transitionSupportRequest("closed", "in_review")).toThrow(
      "INVALID_SUPPORT_TRANSITION",
    );
  });
});
