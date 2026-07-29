export const connectionStatuses = [
  "awaiting_contact_consent",
  "awaiting_payments",
  "partially_paid",
  "fully_paid",
  "contact_revealed",
  "payment_expired",
  "cancellation_pending",
  "refund_pending",
  "refunded",
  "cancelled",
] as const;

export type ConnectionStatus = (typeof connectionStatuses)[number];

export const paymentObligationStates = [
  "pending",
  "processing",
  "paid",
  "failed",
  "cancelled",
  "refund_pending",
  "refunded",
] as const;

export type PaymentObligationState =
  (typeof paymentObligationStates)[number];

export type PaymentProviderKind = "fake" | "toss";

export type RefundKind =
  | "automatic_expiry"
  | "consent_withdrawal"
  | "staff_cancellation"
  | "duplicate_payment"
  | "late_payment"
  | "exceptional";
