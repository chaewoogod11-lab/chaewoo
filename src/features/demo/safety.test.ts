import { describe, expect, it } from "vitest";

import { assertDemoResetAllowed, evaluateDemoSafety } from "./safety";

const safe = {
  enabled: true,
  nodeEnvironment: "development" as const,
  applicationEnvironment: "development" as const,
  databaseUrl:
    "postgresql://postgres:postgres@127.0.0.1:5432/matchmaking_demo",
  approvedDatabaseName: "matchmaking_demo",
};

describe("founder demo safety", () => {
  it("requires an explicit flag, application environment, local host, and name", () => {
    expect(evaluateDemoSafety(safe).allowed).toBe(true);
    expect(evaluateDemoSafety({ ...safe, enabled: false }).allowed).toBe(false);
    expect(
      evaluateDemoSafety({
        ...safe,
        applicationEnvironment: "production",
      }).allowed,
    ).toBe(false);
    expect(
      evaluateDemoSafety({
        ...safe,
        nodeEnvironment: "production",
      }).allowed,
    ).toBe(false);
    expect(
      evaluateDemoSafety({
        ...safe,
        databaseUrl:
          "postgresql://user:password@db.example.com/matchmaking_demo",
      }).allowed,
    ).toBe(false);
    expect(
      evaluateDemoSafety({
        ...safe,
        databaseUrl:
          "postgresql://postgres:postgres@127.0.0.1:5432/matchmaking_mvp",
      }).allowed,
    ).toBe(false);
  });

  it("refuses reset without the database-specific confirmation", () => {
    expect(() => assertDemoResetAllowed(safe)).toThrow(
      "CONFIRMATION_REQUIRED",
    );
    expect(
      assertDemoResetAllowed({
        ...safe,
        confirmation: "RESET_MATCHMAKING_DEMO",
      }),
    ).toBe("matchmaking_demo");
    expect(() =>
      assertDemoResetAllowed({
        ...safe,
        confirmation: "RESET_MATCHMAKING_MVP",
      }),
    ).toThrow("CONFIRMATION_REQUIRED");
  });
});
