import { describe, expect, it } from "vitest";

import {
  decideAccountAccess,
  roleHomePath,
} from "@/features/auth/policy";

describe("protected account access", () => {
  it("allows only active, phone-verified members", () => {
    expect(
      decideAccountAccess({
        accountStatus: "active",
        phoneNumberVerified: true,
      }),
    ).toBe("allow");
  });

  it("requires verification before account access", () => {
    expect(
      decideAccountAccess({
        accountStatus: "active",
        phoneNumberVerified: false,
      }),
    ).toBe("verify_phone");
  });

  it.each(["suspended", "deleted"] as const)(
    "denies %s accounts even when phone-verified",
    (accountStatus) => {
      expect(
        decideAccountAccess({
          accountStatus,
          phoneNumberVerified: true,
        }),
      ).toBe("account_unavailable");
    },
  );

  it("keeps member and staff home areas separate", () => {
    expect(roleHomePath("member")).toBe("/dashboard");
    expect(roleHomePath("operator")).toBe("/admin");
    expect(roleHomePath("admin")).toBe("/admin");
  });
});
