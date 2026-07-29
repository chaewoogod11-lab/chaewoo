import { describe, expect, it } from "vitest";

import {
  assertOwnProfile,
  canAccessPrivatePhoto,
  canPauseProfile,
  canResumeProfile,
  canSuspendAccount,
  canUseAdminArea,
} from "./policy";

describe("profile ownership and staff authorization", () => {
  const member = { userId: "member-a", role: "member" as const };
  const operator = { userId: "operator-a", role: "operator" as const };
  const admin = { userId: "admin-a", role: "admin" as const };

  it("prevents one member from reading another member's photos", () => {
    expect(canAccessPrivatePhoto(member, "member-b")).toBe(false);
    expect(() => assertOwnProfile(member.userId, "member-b")).toThrow(
      "PROFILE_FORBIDDEN",
    );
  });

  it("lets the owner read private photos", () => {
    expect(canAccessPrivatePhoto(member, member.userId)).toBe(true);
  });

  it("denies the admin area to members", () => {
    expect(canUseAdminArea(member.role)).toBe(false);
  });

  it("lets operators and admins review private photos", () => {
    expect(canUseAdminArea(operator.role)).toBe(true);
    expect(canUseAdminArea(admin.role)).toBe(true);
    expect(canAccessPrivatePhoto(operator, "member-a")).toBe(true);
    expect(canAccessPrivatePhoto(admin, "member-a")).toBe(true);
  });

  it("reserves account suspension for admins", () => {
    expect(canSuspendAccount(operator.role)).toBe(false);
    expect(canSuspendAccount(admin.role)).toBe(true);
  });
});

describe("matching pause transitions", () => {
  it("pauses only approved profiles and resumes only paused profiles", () => {
    expect(canPauseProfile("approved")).toBe(true);
    expect(canPauseProfile("submitted")).toBe(false);
    expect(canResumeProfile("paused")).toBe(true);
    expect(canResumeProfile("approved")).toBe(false);
  });
});
