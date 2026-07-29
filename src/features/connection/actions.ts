"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import { recordAnalyticsEventSafely } from "@/features/analytics/repository";

import {
  addConnectionNote,
  cancelConnectionAsAdmin,
  completeOwnFakePayment,
  initiateOwnPayment,
  recordOwnContactConsent,
  requestExceptionalRefundAsAdmin,
  retryRefundAsAdmin,
  withdrawOwnContactConsent,
  type PaymentInitiation,
} from "./repository";

const proposalIdSchema = z.string().uuid();
const scenarioSchema = z.enum([
  "success",
  "failure",
  "cancellation",
  "delayed_success",
  "duplicate_webhook",
]);
const fakeRefundScenarioSchema = z.enum([
  "refund_success",
  "refund_failure",
]);

function stringValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function grantContactConsentAction(formData: FormData) {
  const session = await requireRole(["member"]);
  const proposalId = proposalIdSchema.parse(
    stringValue(formData, "proposalId"),
  );
  if (stringValue(formData, "affirm") !== "yes") {
    redirect(`/introductions/${proposalId}/consent?result=required`);
  }
  await recordOwnContactConsent({
    actorUserId: session.user.id,
    proposalId,
  });
  await recordAnalyticsEventSafely({
    eventName: "contact_consent_completed",
    userId: session.user.id,
    route: `/introductions/${proposalId}/consent`,
    properties: { proposalId },
  });
  redirect(`/introductions/${proposalId}/connection?result=consented`);
}

export async function withdrawContactConsentAction(formData: FormData) {
  const session = await requireRole(["member"]);
  const proposalId = proposalIdSchema.parse(
    stringValue(formData, "proposalId"),
  );
  await withdrawOwnContactConsent({
    actorUserId: session.user.id,
    proposalId,
  });
  redirect(`/introductions/${proposalId}/connection?result=withdrawn`);
}

export type InitiatePaymentActionState =
  | { ok: false; error: string }
  | { ok: true; payment: PaymentInitiation };

export async function initiatePaymentAction(
  proposalIdValue: string,
): Promise<InitiatePaymentActionState> {
  const session = await requireRole(["member"]);
  const proposalId = proposalIdSchema.safeParse(proposalIdValue);
  if (!proposalId.success) return { ok: false, error: "INVALID_REQUEST" };
  try {
    const payment = await initiateOwnPayment({
      actorUserId: session.user.id,
      proposalId: proposalId.data,
    });
    await recordAnalyticsEventSafely({
      eventName: "payment_initiated",
      userId: session.user.id,
      route: `/introductions/${proposalId.data}/payment`,
      properties: {
        proposalId: proposalId.data,
        provider: payment.provider,
      },
    });
    return {
      ok: true,
      payment,
    };
  } catch (error) {
    const code =
      error instanceof Error
        ? (error.message.split(":")[0] ?? "PAYMENT_ERROR")
        : "PAYMENT_ERROR";
    return { ok: false, error: code };
  }
}

export async function completeFakePaymentAction(input: {
  proposalId: string;
  attemptId: string;
  scenario: string;
}): Promise<{ ok: boolean; outcome: string }> {
  const session = await requireRole(["member"]);
  const parsed = z
    .object({
      proposalId: proposalIdSchema,
      attemptId: z.string().uuid(),
      scenario: scenarioSchema,
    })
    .parse(input);
  const result = await completeOwnFakePayment({
    actorUserId: session.user.id,
    ...parsed,
  });
  if (parsed.scenario === "duplicate_webhook" && !("outcome" in result)) {
    await completeOwnFakePayment({
      actorUserId: session.user.id,
      ...parsed,
    });
  }
  if ("outcome" in result) {
    return { ok: false, outcome: result.outcome };
  }
  await recordAnalyticsEventSafely({
    eventName: "own_payment_verified",
    userId: session.user.id,
    route: `/introductions/${parsed.proposalId}/payment`,
    properties: { proposalId: parsed.proposalId, provider: "fake" },
  });
  if (
    result.connectionStatus === "fully_paid" ||
    result.connectionStatus === "contact_revealed"
  ) {
    await recordAnalyticsEventSafely({
      eventName: "connection_completed",
      userId: session.user.id,
      route: `/introductions/${parsed.proposalId}/connection`,
      properties: { proposalId: parsed.proposalId },
    });
  }
  return { ok: true, outcome: result.connectionStatus };
}

export async function addConnectionNoteAction(formData: FormData) {
  const session = await requireRole(["operator", "admin"]);
  const connectionId = z
    .string()
    .uuid()
    .parse(stringValue(formData, "connectionId"));
  await addConnectionNote({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    connectionId,
    note: stringValue(formData, "note"),
    escalate: stringValue(formData, "escalate") === "yes",
  });
  redirect(`/admin/connections/${connectionId}?result=noted`);
}

export async function cancelConnectionAction(formData: FormData) {
  const session = await requireRole(["admin"]);
  const connectionId = z
    .string()
    .uuid()
    .parse(stringValue(formData, "connectionId"));
  await cancelConnectionAsAdmin({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    connectionId,
    reason: stringValue(formData, "reason"),
  });
  redirect(`/admin/connections/${connectionId}?result=cancelled`);
}

export async function exceptionalRefundAction(formData: FormData) {
  const session = await requireRole(["admin"]);
  const obligationId = z
    .string()
    .uuid()
    .parse(stringValue(formData, "obligationId"));
  const scenarioValue = stringValue(formData, "fakeScenario");
  const fakeScenario = scenarioValue
    ? fakeRefundScenarioSchema.parse(scenarioValue)
    : undefined;
  await requestExceptionalRefundAsAdmin({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    obligationId,
    reason: stringValue(formData, "reason"),
    ...(fakeScenario ? { fakeScenario } : {}),
  });
  redirect("/admin/refunds?result=requested");
}

export async function retryRefundAction(formData: FormData) {
  const session = await requireRole(["admin"]);
  const refundRequestId = z
    .string()
    .uuid()
    .parse(stringValue(formData, "refundRequestId"));
  const scenarioValue = stringValue(formData, "fakeScenario");
  const fakeScenario = scenarioValue
    ? fakeRefundScenarioSchema.parse(scenarioValue)
    : undefined;
  await retryRefundAsAdmin({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    refundRequestId,
    ...(fakeScenario ? { fakeScenario } : {}),
  });
  redirect("/admin/refunds?result=retried");
}
