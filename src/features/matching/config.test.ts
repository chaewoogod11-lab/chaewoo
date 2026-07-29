import { describe, expect, it } from "vitest";

import { COMPATIBILITY_WEIGHTS, parseMatchingConfig } from "./config";

describe("matching configuration", () => {
  it("keeps editable compatibility weights normalized", () => {
    expect(
      Object.values(COMPATIBILITY_WEIGHTS).reduce(
        (total, weight) => total + weight,
        0,
      ),
    ).toBe(100);
  });

  it("defaults to 72 hours, short photo tokens, and no external delivery", () => {
    expect(parseMatchingConfig({})).toEqual({
      PROPOSAL_EXPIRY_HOURS: 72,
      PROPOSAL_PHOTO_URL_TTL_SECONDS: 300,
      PROPOSAL_EXTERNAL_NOTIFICATIONS_ENABLED: false,
      EXTERNAL_NOTIFICATIONS_ENABLED: false,
      MATCHING_SHARED_INTEREST_WEIGHT: 5,
    });
  });

  it("rejects unsafe configuration bounds", () => {
    expect(() =>
      parseMatchingConfig({ PROPOSAL_EXPIRY_HOURS: "0" }),
    ).toThrow("Invalid matching configuration");
    expect(() =>
      parseMatchingConfig({ PROPOSAL_PHOTO_URL_TTL_SECONDS: "3600" }),
    ).toThrow("Invalid matching configuration");
  });
});
