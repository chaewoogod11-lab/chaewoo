import { describe, expect, it } from "vitest";

import {
  canApplySanction,
  canReverseSanction,
  shouldMarkUrgent,
} from "./policy";

describe("Phase 5 safety authorization", () => {
  it("keeps permanent sanctions admin-only", () => {
    expect(canApplySanction("operator", "permanent_ban")).toBe(false);
    expect(canApplySanction("admin", "permanent_ban")).toBe(true);
    expect(canReverseSanction("operator")).toBe(false);
    expect(canReverseSanction("admin")).toBe(true);
  });

  it("prioritizes explicit danger and threat reports without legal conclusions", () => {
    expect(
      shouldMarkUrgent({ category: "other", currentlyUnsafe: true }),
    ).toBe(true);
    expect(
      shouldMarkUrgent({
        category: "physical_threat_or_emergency",
        currentlyUnsafe: false,
      }),
    ).toBe(true);
    expect(
      shouldMarkUrgent({ category: "no_show", currentlyUnsafe: false }),
    ).toBe(false);
  });
});
