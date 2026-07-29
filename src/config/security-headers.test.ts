import { describe, expect, it } from "vitest";

import { buildContentSecurityPolicy } from "@/config/security-headers";

describe("content security policy", () => {
  it("uses request nonces without unsafe production script execution", () => {
    const policy = buildContentSecurityPolicy({
      nonce: "random-request-value",
      isDevelopment: false,
    });

    expect(policy).toContain("script-src 'self' 'nonce-random-request-value'");
    expect(policy).toContain("'strict-dynamic'");
    expect(policy).not.toContain("'unsafe-inline'");
    expect(policy).not.toContain("'unsafe-eval'");
    expect(policy).toContain("upgrade-insecure-requests");
  });

  it("allows only the development eval/style exceptions", () => {
    const policy = buildContentSecurityPolicy({
      nonce: "dev-value",
      isDevelopment: true,
    });

    expect(policy).toContain("'unsafe-eval'");
    expect(policy).toContain("style-src 'self' 'unsafe-inline'");
    expect(policy).not.toContain("upgrade-insecure-requests");
  });

  it("allows only named Toss origins for payment frames", () => {
    const policy = buildContentSecurityPolicy({
      nonce: "payment-value",
      isDevelopment: false,
    });

    expect(policy).toContain(
      "frame-src 'self' https://*.tosspayments.com https://*.toss.im",
    );
    expect(policy).not.toContain("frame-src *");
  });
});
