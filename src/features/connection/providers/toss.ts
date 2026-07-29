import "server-only";

import type {
  PaymentProvider,
  VerifiedProviderPayment,
  VerifiedProviderRefund,
} from "./types";
import { PaymentProviderError } from "./types";

const TOSS_API_BASE_URL = "https://api.tosspayments.com";

type TossPayment = {
  paymentKey?: unknown;
  orderId?: unknown;
  status?: unknown;
  totalAmount?: unknown;
  currency?: unknown;
  method?: unknown;
  approvedAt?: unknown;
  cancels?: unknown;
};

type TossCancel = {
  cancelAmount?: unknown;
  canceledAt?: unknown;
  transactionKey?: unknown;
  cancelStatus?: unknown;
};

function safeProviderCode(value: unknown): string {
  if (
    typeof value === "object" &&
    value !== null &&
    "code" in value &&
    typeof value.code === "string"
  ) {
    return value.code.slice(0, 100);
  }
  return "TOSS_PROVIDER_ERROR";
}

function parsePayment(
  value: TossPayment,
  expected: {
    paymentKey?: string;
    orderId: string;
    amount: number;
    currency: "KRW";
    allowedStatuses: readonly string[];
  },
): VerifiedProviderPayment {
  if (
    typeof value.paymentKey !== "string" ||
    typeof value.orderId !== "string" ||
    typeof value.status !== "string" ||
    typeof value.totalAmount !== "number" ||
    value.currency !== "KRW" ||
    value.orderId !== expected.orderId ||
    value.totalAmount !== expected.amount ||
    value.currency !== expected.currency ||
    (expected.paymentKey && value.paymentKey !== expected.paymentKey) ||
    !expected.allowedStatuses.includes(value.status)
  ) {
    throw new PaymentProviderError("TOSS_VERIFICATION_MISMATCH", false);
  }
  return {
    provider: "toss",
    paymentKey: value.paymentKey,
    orderId: value.orderId,
    status: value.status as "DONE" | "CANCELED",
    totalAmount: value.totalAmount,
    currency: "KRW",
    method: typeof value.method === "string" ? value.method : null,
    approvedAt:
      typeof value.approvedAt === "string" ? value.approvedAt : null,
  };
}

export class TossPaymentProvider implements PaymentProvider {
  readonly kind = "toss" as const;
  private readonly authorization: string;

  constructor(
    private readonly secretKey: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {
    if (!secretKey.trim()) throw new Error("TOSS_SECRET_KEY_REQUIRED");
    this.authorization = `Basic ${Buffer.from(`${secretKey}:`).toString(
      "base64",
    )}`;
  }

  private async request(
    path: string,
    init: RequestInit,
  ): Promise<TossPayment> {
    let response: Response;
    try {
      response = await this.fetcher(`${TOSS_API_BASE_URL}${path}`, {
        ...init,
        headers: {
          Authorization: this.authorization,
          "Content-Type": "application/json",
          ...(init.headers ?? {}),
        },
        cache: "no-store",
      });
    } catch {
      throw new PaymentProviderError("TOSS_NETWORK_ERROR", true);
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new PaymentProviderError("TOSS_INVALID_RESPONSE", true);
    }
    if (!response.ok) {
      throw new PaymentProviderError(
        safeProviderCode(payload),
        response.status >= 500 || response.status === 429,
      );
    }
    if (typeof payload !== "object" || payload === null) {
      throw new PaymentProviderError("TOSS_INVALID_RESPONSE", true);
    }
    return payload as TossPayment;
  }

  async confirm(input: {
    paymentKey: string;
    orderId: string;
    amount: number;
    currency: "KRW";
    idempotencyKey: string;
  }): Promise<VerifiedProviderPayment> {
    const payload = await this.request("/v1/payments/confirm", {
      method: "POST",
      headers: { "Idempotency-Key": input.idempotencyKey },
      body: JSON.stringify({
        paymentKey: input.paymentKey,
        orderId: input.orderId,
        amount: input.amount,
      }),
    });
    return parsePayment(payload, {
      paymentKey: input.paymentKey,
      orderId: input.orderId,
      amount: input.amount,
      currency: input.currency,
      allowedStatuses: ["DONE"],
    });
  }

  async lookup(input: {
    paymentKey?: string;
    orderId: string;
    expectedAmount: number;
    expectedCurrency: "KRW";
  }): Promise<VerifiedProviderPayment> {
    const path = input.paymentKey
      ? `/v1/payments/${encodeURIComponent(input.paymentKey)}`
      : `/v1/payments/orders/${encodeURIComponent(input.orderId)}`;
    const payload = await this.request(path, { method: "GET" });
    return parsePayment(payload, {
      orderId: input.orderId,
      amount: input.expectedAmount,
      currency: input.expectedCurrency,
      allowedStatuses: ["DONE", "CANCELED"],
      ...(input.paymentKey ? { paymentKey: input.paymentKey } : {}),
    });
  }

  async refund(input: {
    paymentKey: string;
    orderId: string;
    amount: number;
    currency: "KRW";
    reason: string;
    idempotencyKey: string;
  }): Promise<VerifiedProviderRefund> {
    const payload = await this.request(
      `/v1/payments/${encodeURIComponent(input.paymentKey)}/cancel`,
      {
        method: "POST",
        headers: { "Idempotency-Key": input.idempotencyKey },
        body: JSON.stringify({ cancelReason: input.reason }),
      },
    );
    const verified = parsePayment(payload, {
      paymentKey: input.paymentKey,
      orderId: input.orderId,
      amount: input.amount,
      currency: input.currency,
      allowedStatuses: ["CANCELED"],
    });
    if (!Array.isArray(payload.cancels) || payload.cancels.length === 0) {
      throw new PaymentProviderError("TOSS_REFUND_NOT_CONFIRMED", true);
    }
    const cancel = payload.cancels.at(-1) as TossCancel;
    if (
      cancel.cancelStatus !== "DONE" ||
      cancel.cancelAmount !== input.amount ||
      typeof cancel.transactionKey !== "string" ||
      typeof cancel.canceledAt !== "string"
    ) {
      throw new PaymentProviderError("TOSS_REFUND_MISMATCH", false);
    }
    return {
      provider: "toss",
      paymentKey: verified.paymentKey,
      orderId: verified.orderId,
      status: "CANCELED",
      transactionKey: cancel.transactionKey,
      cancelledAmount: cancel.cancelAmount,
      cancelledAt: cancel.canceledAt,
    };
  }
}
