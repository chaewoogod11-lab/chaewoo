import "server-only";

import type {
  FakePaymentScenario,
  FakeRefundScenario,
  PaymentProvider,
  VerifiedProviderPayment,
  VerifiedProviderRefund,
} from "./types";
import { PaymentProviderError } from "./types";

function fakePaymentKey(
  scenario: FakePaymentScenario,
  orderId: string,
): string {
  return `fake_${scenario}_${orderId}`;
}

function scenarioFromPaymentKey(paymentKey: string): FakePaymentScenario {
  const match = paymentKey.match(
    /^fake_(success|failure|cancellation|delayed_success|duplicate_webhook)_/,
  );
  if (!match) throw new PaymentProviderError("FAKE_PAYMENT_KEY_INVALID", false);
  return match[1] as FakePaymentScenario;
}

function fakePaidResult(input: {
  paymentKey: string;
  orderId: string;
  amount: number;
}): VerifiedProviderPayment {
  return {
    provider: "fake",
    paymentKey: input.paymentKey,
    orderId: input.orderId,
    status: "DONE",
    totalAmount: input.amount,
    currency: "KRW",
    method: "개발용 가상 결제",
    approvedAt: new Date().toISOString(),
  };
}

export class FakePaymentProvider implements PaymentProvider {
  readonly kind = "fake" as const;

  constructor(input: { nodeEnv: string; enabled: boolean }) {
    if (input.nodeEnv === "production" || !input.enabled) {
      throw new Error("FAKE_PAYMENT_PROVIDER_DISABLED");
    }
  }

  async confirm(input: {
    paymentKey: string;
    orderId: string;
    amount: number;
    currency: "KRW";
    idempotencyKey: string;
    fakeScenario?: FakePaymentScenario;
  }): Promise<VerifiedProviderPayment> {
    const scenario = input.fakeScenario ?? scenarioFromPaymentKey(input.paymentKey);
    const expectedKey = fakePaymentKey(scenario, input.orderId);
    if (input.paymentKey !== expectedKey) {
      throw new PaymentProviderError("FAKE_ORDER_MISMATCH", false);
    }
    if (scenario === "failure") {
      throw new PaymentProviderError("FAKE_PAYMENT_FAILED", true);
    }
    if (scenario === "cancellation") {
      throw new PaymentProviderError("FAKE_PAYMENT_CANCELLED", false);
    }
    return fakePaidResult(input);
  }

  async lookup(input: {
    paymentKey?: string;
    orderId: string;
    expectedAmount: number;
    expectedCurrency: "KRW";
  }): Promise<VerifiedProviderPayment> {
    if (!input.paymentKey) {
      throw new PaymentProviderError("FAKE_PAYMENT_KEY_REQUIRED", false);
    }
    const scenario = scenarioFromPaymentKey(input.paymentKey);
    if (
      !["success", "delayed_success", "duplicate_webhook"].includes(scenario)
    ) {
      throw new PaymentProviderError("FAKE_PAYMENT_NOT_COMPLETED", true);
    }
    if (input.paymentKey !== fakePaymentKey(scenario, input.orderId)) {
      throw new PaymentProviderError("FAKE_ORDER_MISMATCH", false);
    }
    return fakePaidResult({
      paymentKey: input.paymentKey,
      orderId: input.orderId,
      amount: input.expectedAmount,
    });
  }

  async refund(input: {
    paymentKey: string;
    orderId: string;
    amount: number;
    currency: "KRW";
    reason: string;
    idempotencyKey: string;
    fakeScenario?: FakeRefundScenario;
  }): Promise<VerifiedProviderRefund> {
    if (input.fakeScenario === "refund_failure") {
      throw new PaymentProviderError("FAKE_REFUND_FAILED", true);
    }
    return {
      provider: "fake",
      paymentKey: input.paymentKey,
      orderId: input.orderId,
      status: "CANCELED",
      transactionKey: `fake_refund_${input.idempotencyKey}`,
      cancelledAmount: input.amount,
      cancelledAt: new Date().toISOString(),
    };
  }
}

export function buildFakePaymentKey(
  scenario: FakePaymentScenario,
  orderId: string,
): string {
  return fakePaymentKey(scenario, orderId);
}
