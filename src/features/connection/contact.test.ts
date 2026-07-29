import { describe, expect, it } from "vitest";

import { contactFingerprint, maskVerifiedMobile } from "./contact";

describe("contact privacy helpers", () => {
  it("shows only a masked Korean verified mobile number", () => {
    expect(maskVerifiedMobile("+821012341234")).toBe("010-****-1234");
  });

  it("stores a keyed fingerprint rather than the contact value", () => {
    const phone = "+821012341234";
    const fingerprint = contactFingerprint(phone, "s".repeat(32));
    expect(fingerprint).toHaveLength(64);
    expect(fingerprint).not.toContain(phone);
  });
});
