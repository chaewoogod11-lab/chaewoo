"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import { getProductConfig } from "@/config/product";
import { recordAnalyticsEventSafely } from "@/features/analytics/repository";

import {
  cancelProposalAsStaff,
  createDraftProposal,
  excludeCandidate,
  markOwnNotificationRead,
  resetProposalAsAdmin,
  respondToProposal,
  sendProposal,
  setProposalReady,
  updateDraftProposal,
} from "./repository";
import {
  candidateExclusionSchema,
  createDraftProposalSchema,
  proposalCancellationSchema,
  proposalResetSchema,
  proposalResponseSchema,
} from "./validation";

function stringValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function proposalPath(proposalId: string, result: string): string {
  return `/admin/matching/proposals/${proposalId}?result=${result}`;
}

export async function createDraftProposalAction(formData: FormData) {
  const session = await requireRole(["operator", "admin"]);
  const proposalSchema = createDraftProposalSchema(
    getProductConfig().introduction.minimumMemberReasonLength,
  );
  const parsed = proposalSchema.safeParse({
    memberAProfileId: stringValue(formData, "memberAProfileId"),
    memberBProfileId: stringValue(formData, "memberBProfileId"),
    internalRationale: stringValue(formData, "internalRationale"),
    memberAReason: stringValue(formData, "memberAReason"),
    memberBReason: stringValue(formData, "memberBReason"),
    internalNotes: stringValue(formData, "internalNotes"),
    repeatOverrideReason: stringValue(formData, "repeatOverrideReason"),
  });
  if (!parsed.success) {
    const a = encodeURIComponent(stringValue(formData, "memberAProfileId"));
    const b = encodeURIComponent(stringValue(formData, "memberBProfileId"));
    redirect(`/admin/matching/compare?a=${a}&b=${b}&result=invalid`);
  }
  const proposalId = await createDraftProposal({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    ...parsed.data,
  });
  redirect(proposalPath(proposalId, "created"));
}

export async function updateDraftProposalAction(formData: FormData) {
  const session = await requireRole(["operator", "admin"]);
  const proposalId = z.string().uuid().parse(stringValue(formData, "proposalId"));
  const parsed = createDraftProposalSchema(
    getProductConfig().introduction.minimumMemberReasonLength,
  )
    .omit({
      memberAProfileId: true,
      memberBProfileId: true,
      repeatOverrideReason: true,
    })
    .safeParse({
      internalRationale: stringValue(formData, "internalRationale"),
      memberAReason: stringValue(formData, "memberAReason"),
      memberBReason: stringValue(formData, "memberBReason"),
      internalNotes: stringValue(formData, "internalNotes"),
    });
  if (!parsed.success) redirect(proposalPath(proposalId, "invalid"));
  await updateDraftProposal({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    proposalId,
    ...parsed.data,
  });
  redirect(proposalPath(proposalId, "updated"));
}

export async function readyProposalAction(formData: FormData) {
  const session = await requireRole(["operator", "admin"]);
  const proposalId = z.string().uuid().parse(stringValue(formData, "proposalId"));
  await setProposalReady({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    proposalId,
  });
  redirect(proposalPath(proposalId, "ready"));
}

export async function sendProposalAction(formData: FormData) {
  const session = await requireRole(["operator", "admin"]);
  const proposalId = z.string().uuid().parse(stringValue(formData, "proposalId"));
  await sendProposal({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    proposalId,
  });
  redirect(proposalPath(proposalId, "sent"));
}

export async function cancelProposalAction(formData: FormData) {
  const session = await requireRole(["operator", "admin"]);
  const parsed = proposalCancellationSchema.parse({
    proposalId: stringValue(formData, "proposalId"),
    reason: stringValue(formData, "reason"),
  });
  await cancelProposalAsStaff({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    ...parsed,
  });
  redirect(proposalPath(parsed.proposalId, "cancelled"));
}

export async function resetProposalAction(formData: FormData) {
  const session = await requireRole(["admin"]);
  const parsed = proposalResetSchema.parse({
    proposalId: stringValue(formData, "proposalId"),
    reason: stringValue(formData, "reason"),
  });
  await resetProposalAsAdmin({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    ...parsed,
  });
  redirect(proposalPath(parsed.proposalId, "reset"));
}

export async function excludeCandidateAction(formData: FormData) {
  const session = await requireRole(["operator", "admin"]);
  const parsed = candidateExclusionSchema.parse({
    baseProfileId: stringValue(formData, "baseProfileId"),
    candidateProfileId: stringValue(formData, "candidateProfileId"),
    note: stringValue(formData, "note"),
  });
  await excludeCandidate({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    ...parsed,
  });
  redirect(`/admin/matching/candidates?base=${parsed.baseProfileId}&result=excluded`);
}

export async function respondToProposalAction(formData: FormData) {
  const session = await requireRole(["member"]);
  const parsed = proposalResponseSchema.parse({
    proposalId: stringValue(formData, "proposalId"),
    response: stringValue(formData, "response"),
  });
  await respondToProposal({
    actorUserId: session.user.id,
    ...parsed,
  });
  await recordAnalyticsEventSafely({
    eventName:
      parsed.response === "accepted"
        ? "introduction_accepted"
        : "introduction_declined",
    userId: session.user.id,
    route: `/introductions/${parsed.proposalId}`,
    properties: { proposalId: parsed.proposalId },
  });
  redirect(`/introductions/${parsed.proposalId}/result`);
}

export async function markNotificationReadAction(formData: FormData) {
  const session = await requireRole(["member"]);
  const notificationId = z
    .string()
    .uuid()
    .parse(stringValue(formData, "notificationId"));
  await markOwnNotificationRead(session.user.id, notificationId);
  redirect("/notifications");
}
