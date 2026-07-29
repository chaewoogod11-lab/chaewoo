import type { PaymentProviderKind } from "../types";

export type VerifiedProviderPayment = {
  provider: PaymentProviderKind;
  paymentKey: string;
  orderId: string;
  status: "DONE" | "CANCELED";
  totalAmount: number;
  currency: "KRW";
  method: string | null;
  approvedAt: string | null;
};

export type VerifiedProviderRefund = {
  provider: PaymentProviderKind;
  paymentKey: string;
  orderId: string;
  status: "CANCELED";
  transactionKey: string;
  cancelledAmount: number;
  cancelledAt: string;
};

export type FakePaymentScenario =
  | "success"
  | "failure"
  | "cancellation"
  | "delayed_success"
  | "duplicate_webhook";

export type FakeRefundScenario = "refund_success" | "refund_failure";

export class PaymentProviderError extends Error {
  constructor(
    readonly code: string,
    readonly retryable: boolean,
  ) {
    super(code);
    this.name = "PaymentProviderError";
  }
}

export interface PaymentProvider {
  readonly kind: PaymentProviderKind;

  confirm(input: {
    paymentKey: string;
    orderId: string;
    amount: number;
    currency: "KRW";
    idempotencyKey: string;
    fakeScenario?: FakePaymentScenario;
  }): Promise<VerifiedProviderPayment>;

  lookup(input: {
    paymentKey?: string;
    orderId: string;
    expectedAmount: number;
    expectedCurrency: "KRW";
  }): Promise<VerifiedProviderPayment>;

  refund(input: {
    paymentKey: string;
    orderId: string;
    amount: number;
    currency: "KRW";
    reason: string;
    idempotencyKey: string;
    fakeScenario?: FakeRefundScenario;
  }): Promise<VerifiedProviderRefund>;
}
