import { describe, expect, it } from "vitest";

import { buildFakePaymentKey, FakePaymentProvider } from "./fake";

describe("development fake payment provider", () => {
  it("refuses to initialize in production", () => {
    expect(
      () => new FakePaymentProvider({ nodeEnv: "production", enabled: true }),
    ).toThrow("FAKE_PAYMENT_PROVIDER_DISABLED");
  });

  it("supports deterministic success and failure", async () => {
    const provider = new FakePaymentProvider({
      nodeEnv: "test",
      enabled: true,
    });
    const orderId = "order_test_123";
    await expect(
      provider.confirm({
        paymentKey: buildFakePaymentKey("success", orderId),
        orderId,
        amount: 5000,
        currency: "KRW",
        idempotencyKey: "confirm_123",
        fakeScenario: "success",
      }),
    ).resolves.toMatchObject({ status: "DONE", totalAmount: 5000, orderId });
    await expect(
      provider.confirm({
        paymentKey: buildFakePaymentKey("failure", orderId),
        orderId,
        amount: 5000,
        currency: "KRW",
        idempotencyKey: "confirm_124",
        fakeScenario: "failure",
      }),
    ).rejects.toThrow("FAKE_PAYMENT_FAILED");
  });

  it("supports deterministic refund success and failure", async () => {
    const provider = new FakePaymentProvider({
      nodeEnv: "test",
      enabled: true,
    });
    await expect(
      provider.refund({
        paymentKey: "fake_success_order_test_123",
        orderId: "order_test_123",
        amount: 5000,
        currency: "KRW",
        reason: "개발 테스트 자동 환불 사유입니다.",
        idempotencyKey: "refund_123",
        fakeScenario: "refund_success",
      }),
    ).resolves.toMatchObject({ status: "CANCELED", cancelledAmount: 5000 });
    await expect(
      provider.refund({
        paymentKey: "fake_success_order_test_123",
        orderId: "order_test_123",
        amount: 5000,
        currency: "KRW",
        reason: "개발 테스트 자동 환불 사유입니다.",
        idempotencyKey: "refund_124",
        fakeScenario: "refund_failure",
      }),
    ).rejects.toThrow("FAKE_REFUND_FAILED");
  });
});
