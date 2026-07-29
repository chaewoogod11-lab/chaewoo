import type {
  ConnectionStatus,
  PaymentObligationState,
} from "./types";

function invalidTransition(
  domain: "connection" | "payment",
  from: string,
  event: string,
): never {
  throw new Error(
    `${domain.toUpperCase()}_INVALID_TRANSITION:${from}:${event}`,
  );
}

export function afterBothContactConsents(
  status: ConnectionStatus,
): ConnectionStatus {
  if (status !== "awaiting_contact_consent") {
    return invalidTransition("connection", status, "both_consented");
  }
  return "awaiting_payments";
}

export function afterVerifiedPayment(
  status: ConnectionStatus,
  paidParticipantCount: number,
): ConnectionStatus {
  if (
    status !== "awaiting_payments" &&
    status !== "partially_paid" &&
    status !== "fully_paid"
  ) {
    return invalidTransition("connection", status, "payment_verified");
  }
  if (paidParticipantCount === 1) return "partially_paid";
  if (paidParticipantCount === 2) return "fully_paid";
  return invalidTransition(
    "connection",
    status,
    `payment_count_${paidParticipantCount}`,
  );
}

export function afterContactAccess(
  status: ConnectionStatus,
): ConnectionStatus {
  if (status === "contact_revealed") return status;
  if (status !== "fully_paid") {
    return invalidTransition("connection", status, "contact_access");
  }
  return "contact_revealed";
}

export function afterPaymentDeadline(
  status: ConnectionStatus,
  paidParticipantCount: number,
): ConnectionStatus {
  if (status !== "awaiting_payments" && status !== "partially_paid") {
    return invalidTransition("connection", status, "payment_deadline");
  }
  if (paidParticipantCount === 0) return "payment_expired";
  if (paidParticipantCount === 1) return "refund_pending";
  return invalidTransition(
    "connection",
    status,
    `deadline_paid_count_${paidParticipantCount}`,
  );
}

export function afterStaffCancellation(
  status: ConnectionStatus,
  paidParticipantCount: number,
  reason: string,
): ConnectionStatus {
  if (reason.trim().length < 10) {
    throw new Error("CONNECTION_CANCELLATION_REASON_REQUIRED");
  }
  if (
    ![
      "awaiting_contact_consent",
      "awaiting_payments",
      "partially_paid",
    ].includes(status)
  ) {
    return invalidTransition("connection", status, "staff_cancel");
  }
  if (paidParticipantCount === 0) return "cancelled";
  if (paidParticipantCount === 1) return "refund_pending";
  return invalidTransition(
    "connection",
    status,
    `cancel_paid_count_${paidParticipantCount}`,
  );
}

export function afterConsentWithdrawal(
  status: ConnectionStatus,
  ownPaymentState: PaymentObligationState,
  paidParticipantCount: number,
): ConnectionStatus {
  if (
    !["awaiting_payments", "partially_paid"].includes(status) ||
    !["pending", "failed"].includes(ownPaymentState)
  ) {
    return invalidTransition(
      "connection",
      status,
      "contact_consent_withdrawal",
    );
  }
  if (paidParticipantCount === 0) return "cancelled";
  if (paidParticipantCount === 1) return "refund_pending";
  return invalidTransition(
    "connection",
    status,
    `contact_consent_withdrawal_paid_count_${paidParticipantCount}`,
  );
}

export function afterAllRefundsCompleted(
  status: ConnectionStatus,
): ConnectionStatus {
  if (status !== "refund_pending") {
    return invalidTransition("connection", status, "refunds_completed");
  }
  return "refunded";
}

export function beginPaymentProcessing(
  state: PaymentObligationState,
): PaymentObligationState {
  if (!["pending", "failed"].includes(state)) {
    return invalidTransition("payment", state, "begin_processing");
  }
  return "processing";
}

export function completeVerifiedPayment(
  state: PaymentObligationState,
): PaymentObligationState {
  if (state === "paid") return state;
  if (!["pending", "processing", "failed"].includes(state)) {
    return invalidTransition("payment", state, "verified_paid");
  }
  return "paid";
}

export function failPayment(
  state: PaymentObligationState,
): PaymentObligationState {
  if (state !== "processing") {
    return invalidTransition("payment", state, "failed");
  }
  return "failed";
}

export function beginRefund(
  state: PaymentObligationState,
): PaymentObligationState {
  if (state === "refund_pending") return state;
  if (state !== "paid") {
    return invalidTransition("payment", state, "begin_refund");
  }
  return "refund_pending";
}

export function completeRefund(
  state: PaymentObligationState,
): PaymentObligationState {
  if (state === "refunded") return state;
  if (state !== "refund_pending") {
    return invalidTransition("payment", state, "refund_completed");
  }
  return "refunded";
}
