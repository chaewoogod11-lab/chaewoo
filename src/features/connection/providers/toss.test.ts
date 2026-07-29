import { describe, expect, it, vi } from "vitest";

import { TossPaymentProvider } from "./toss";

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Toss server provider", () => {
  it("confirms only a matching server response", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      response({
        paymentKey: "pay_123",
        orderId: "order_123",
        status: "DONE",
        totalAmount: 5000,
        currency: "KRW",
        method: "카드",
        approvedAt: "2026-07-28T00:00:00+09:00",
      }),
    );
    const provider = new TossPaymentProvider("test_secret", fetcher);
    await expect(
      provider.confirm({
        paymentKey: "pay_123",
        orderId: "order_123",
        amount: 5000,
        currency: "KRW",
        idempotencyKey: "confirm_123",
      }),
    ).resolves.toMatchObject({ status: "DONE", totalAmount: 5000 });
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.tosspayments.com/v1/payments/confirm",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: expect.stringMatching(/^Basic /),
          "Idempotency-Key": "confirm_123",
        }),
      }),
    );
  });

  it("rejects an amount mismatch", async () => {
    const provider = new TossPaymentProvider(
      "test_secret",
      vi.fn<typeof fetch>().mockResolvedValue(
        response({
          paymentKey: "pay_123",
          orderId: "order_123",
          status: "DONE",
          totalAmount: 1,
          currency: "KRW",
        }),
      ),
    );
    await expect(
      provider.confirm({
        paymentKey: "pay_123",
        orderId: "order_123",
        amount: 5000,
        currency: "KRW",
        idempotencyKey: "confirm_123",
      }),
    ).rejects.toThrow("TOSS_VERIFICATION_MISMATCH");
  });

  it("requires provider-confirmed full cancellation", async () => {
    const provider = new TossPaymentProvider(
      "test_secret",
      vi.fn<typeof fetch>().mockResolvedValue(
        response({
          paymentKey: "pay_123",
          orderId: "order_123",
          status: "CANCELED",
          totalAmount: 5000,
          currency: "KRW",
          cancels: [
            {
              cancelAmount: 5000,
              canceledAt: "2026-07-28T00:00:00+09:00",
              transactionKey: "cancel_123",
              cancelStatus: "DONE",
            },
          ],
        }),
      ),
    );
    await expect(
      provider.refund({
        paymentKey: "pay_123",
        orderId: "order_123",
        amount: 5000,
        currency: "KRW",
        reason: "상대방 결제 기한 만료에 따른 자동 환불입니다.",
        idempotencyKey: "refund_123",
      }),
    ).resolves.toMatchObject({
      status: "CANCELED",
      cancelledAmount: 5000,
    });
  });
});
