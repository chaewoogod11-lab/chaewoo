import { describe, expect, it } from "vitest";

import {
  signProposalPhotoToken,
  verifyProposalPhotoToken,
} from "./photo-token";

describe("short-lived proposal photo access", () => {
  const input = {
    proposalId: "proposal",
    photoId: "photo",
    userId: "member",
    expires: 1_000,
  };
  const secret = "test-secret-at-least-32-characters";

  it("accepts a valid unexpired recipient-bound signature", () => {
    const signature = signProposalPhotoToken(input, secret);
    expect(
      verifyProposalPhotoToken(
        { ...input, signature, nowSeconds: 999 },
        secret,
      ),
    ).toBe(true);
  });

  it("rejects expired or cross-recipient signatures", () => {
    const signature = signProposalPhotoToken(input, secret);
    expect(
      verifyProposalPhotoToken(
        { ...input, signature, nowSeconds: 1_000 },
        secret,
      ),
    ).toBe(false);
    expect(
      verifyProposalPhotoToken(
        { ...input, userId: "other", signature, nowSeconds: 999 },
        secret,
      ),
    ).toBe(false);
  });
});
