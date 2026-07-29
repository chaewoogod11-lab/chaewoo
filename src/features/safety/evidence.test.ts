import { describe, expect, it } from "vitest";

import {
  createMalwareScanner,
  prepareEvidence,
  signEvidenceAccess,
  verifyEvidenceAccess,
} from "./evidence";

describe("private evidence processing", () => {
  it("rejects production-required scanning when no scanner exists", () => {
    expect(() =>
      createMalwareScanner({
        NODE_ENV: "production",
        EVIDENCE_SECURITY_PROCESSING_REQUIRED: "true",
        EVIDENCE_MALWARE_SCANNER: "disabled",
      }),
    ).toThrow("EVIDENCE_SCANNER_REQUIRED");
  });

  it("validates PDF signatures without exposing original filenames", () => {
    const prepared = prepareEvidence({
      bytes: new TextEncoder().encode("%PDF-1.4\nfictional\n%%EOF"),
      declaredContentType: "application/pdf",
      maxBytes: 1024,
    });
    expect(prepared.contentType).toBe("application/pdf");
    expect(prepared.storageKey).toMatch(/^[a-f0-9-]{36}$/);
    expect(prepared.checksumSha256).toHaveLength(64);
    expect(prepared.sanitized).toBe(false);
  });

  it("binds short-lived evidence access to the exact viewer", () => {
    const input = {
      evidenceId: "11111111-1111-4111-8111-111111111111",
      viewerUserId: "viewer-a",
      expiresAt: 2_000,
      secret: "test-secret-at-least-32-characters",
    };
    const signature = signEvidenceAccess(input);
    expect(
      verifyEvidenceAccess({ ...input, signature, now: 1_000 }),
    ).toBe(true);
    expect(
      verifyEvidenceAccess({
        ...input,
        viewerUserId: "viewer-b",
        signature,
        now: 1_000,
      }),
    ).toBe(false);
    expect(
      verifyEvidenceAccess({ ...input, signature, now: 2_001 }),
    ).toBe(false);
  });
});
