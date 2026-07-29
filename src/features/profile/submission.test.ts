import { describe, expect, it } from "vitest";

import { validateSubmissionReadiness } from "./submission";

describe("profile submission boundary", () => {
  it("blocks an underage and incomplete submission", () => {
    const result = validateSubmissionReadiness(
      {
        birthDate: "2008-07-29",
        sectionPayloads: {},
        photoCount: 2,
      },
      "2026-07-28",
    );

    expect(result).toEqual({
      ready: false,
      reasons: expect.arrayContaining([
        "UNDERAGE",
        "MISSING_PHOTOS",
        "MISSING_SECTION:basic",
        "MISSING_SECTION:introduction",
      ]),
    });
  });
});
