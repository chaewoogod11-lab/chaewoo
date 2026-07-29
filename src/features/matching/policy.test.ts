import { describe, expect, it } from "vitest";

import {
  canManageMatching,
  canReadMemberProposal,
  canResetProposal,
} from "./policy";

describe("matching authorization policy", () => {
  it("keeps candidate and proposal administration staff-only", () => {
    expect(canManageMatching("member")).toBe(false);
    expect(canManageMatching("operator")).toBe(true);
    expect(canManageMatching("admin")).toBe(true);
  });

  it("reserves response resets for admins", () => {
    expect(canResetProposal("member")).toBe(false);
    expect(canResetProposal("operator")).toBe(false);
    expect(canResetProposal("admin")).toBe(true);
  });

  it("allows only a proposal participant to read a member payload", () => {
    expect(canReadMemberProposal("member-a", ["member-a", "member-b"])).toBe(
      true,
    );
    expect(canReadMemberProposal("member-c", ["member-a", "member-b"])).toBe(
      false,
    );
  });
});
