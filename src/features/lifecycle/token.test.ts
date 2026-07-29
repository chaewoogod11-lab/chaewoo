import { beforeEach, describe, expect, it, vi } from "vitest";

const secret = "phase-five-export-signing-secret-123456789";

vi.mock("@/config/env", () => ({
  getServerEnv: () => ({ BETTER_AUTH_SECRET: secret }),
}));

describe("data export token", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("is viewer-bound and expires", async () => {
    const { createDataExportToken, verifyDataExportToken } = await import(
      "./token"
    );
    const expiresAt = Date.UTC(2026, 6, 30);
    const token = createDataExportToken({
      exportId: "export-1",
      userId: "user-1",
      expiresAt,
    });
    expect(
      verifyDataExportToken(token, {
        exportId: "export-1",
        userId: "user-1",
        now: new Date(expiresAt - 1),
      }),
    ).toBe(true);
    expect(
      verifyDataExportToken(token, {
        exportId: "export-1",
        userId: "user-2",
        now: new Date(expiresAt - 1),
      }),
    ).toBe(false);
    expect(
      verifyDataExportToken(token, {
        exportId: "export-1",
        userId: "user-1",
        now: new Date(expiresAt),
      }),
    ).toBe(false);
  });
});
