import { describe, expect, it } from "vitest";

import {
  afterAllRefundsCompleted,
  afterBothContactConsents,
  afterConsentWithdrawal,
  afterContactAccess,
  afterPaymentDeadline,
  afterStaffCancellation,
  afterVerifiedPayment,
  beginRefund,
  completeRefund,
  completeVerifiedPayment,
} from "./state-machine";

describe("connection state machine", () => {
  it("opens payment only after both contact consents", () => {
    expect(afterBothContactConsents("awaiting_contact_consent")).toBe(
      "awaiting_payments",
    );
    expect(() => afterBothContactConsents("awaiting_payments")).toThrow(
      "INVALID_TRANSITION",
    );
  });

  it("uses independent payment completion to derive connection state", () => {
    expect(afterVerifiedPayment("awaiting_payments", 1)).toBe("partially_paid");
    expect(afterVerifiedPayment("partially_paid", 2)).toBe("fully_paid");
  });

  it("never allows contact access before both verified payments", () => {
    expect(() => afterContactAccess("partially_paid")).toThrow(
      "INVALID_TRANSITION",
    );
    expect(afterContactAccess("fully_paid")).toBe("contact_revealed");
    expect(afterContactAccess("contact_revealed")).toBe("contact_revealed");
  });

  it("expires unpaid connections and refunds one-sided payments", () => {
    expect(afterPaymentDeadline("awaiting_payments", 0)).toBe(
      "payment_expired",
    );
    expect(afterPaymentDeadline("partially_paid", 1)).toBe("refund_pending");
  });

  it("requires a staff cancellation reason and cannot cancel after reveal", () => {
    expect(() =>
      afterStaffCancellation("awaiting_payments", 0, "짧음"),
    ).toThrow("REASON_REQUIRED");
    expect(
      afterStaffCancellation(
        "awaiting_payments",
        0,
        "운영 취소에 필요한 충분한 내부 사유입니다.",
      ),
    ).toBe("cancelled");
    expect(() =>
      afterStaffCancellation(
        "contact_revealed",
        0,
        "이미 공개된 연결은 취소할 수 없습니다.",
      ),
    ).toThrow("INVALID_TRANSITION");
  });

  it("allows an unpaid participant to withdraw consent and refunds one prior payer", () => {
    expect(
      afterConsentWithdrawal("awaiting_payments", "pending", 0),
    ).toBe("cancelled");
    expect(
      afterConsentWithdrawal("partially_paid", "pending", 1),
    ).toBe("refund_pending");
    expect(() =>
      afterConsentWithdrawal("partially_paid", "paid", 1),
    ).toThrow("INVALID_TRANSITION");
    expect(() =>
      afterConsentWithdrawal("fully_paid", "pending", 2),
    ).toThrow("INVALID_TRANSITION");
  });

  it("keeps refund transitions idempotent", () => {
    expect(beginRefund("paid")).toBe("refund_pending");
    expect(beginRefund("refund_pending")).toBe("refund_pending");
    expect(completeRefund("refund_pending")).toBe("refunded");
    expect(completeRefund("refunded")).toBe("refunded");
    expect(afterAllRefundsCompleted("refund_pending")).toBe("refunded");
  });

  it("keeps duplicate verified payment confirmation idempotent", () => {
    expect(completeVerifiedPayment("processing")).toBe("paid");
    expect(completeVerifiedPayment("paid")).toBe("paid");
  });
});
