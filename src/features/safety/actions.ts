"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import { requireEnabledFeature } from "@/config/product";

import {
  addModerationCaseNote,
  applySanctionAsAdmin,
  blockOwnIntroductionPair,
  reverseSanctionAsAdmin,
  submitMemberReport,
  transitionModerationCaseAsStaff,
  uploadReportEvidence,
} from "./repository";
import {
  memberReportSubmissionSchema,
  moderationNoteSchema,
  moderationTransitionSchema,
  pairBlockSchema,
  sanctionReversalSchema,
  sanctionSchema,
} from "./validation";

function stringValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function checked(formData: FormData, key: string): boolean {
  return formData.get(key) === "on";
}

export async function submitMemberReportAction(formData: FormData) {
  const session = await requireRole(["member"]);
  const mismatchFields = formData
    .getAll("mismatchFields")
    .filter((value): value is string => typeof value === "string");
  const parsed = memberReportSubmissionSchema.parse({
    proposalId: stringValue(formData, "proposalId"),
    category: stringValue(formData, "category"),
    description: stringValue(formData, "description"),
    occurredAt: stringValue(formData, "occurredAt") || undefined,
    contactOngoing: checked(formData, "contactOngoing"),
    currentlyUnsafe: checked(formData, "currentlyUnsafe"),
    wantsBlock: checked(formData, "wantsBlock"),
    wantsSupportContact: checked(formData, "wantsSupportContact"),
    details: {
      meetingDate: stringValue(formData, "meetingDate") || undefined,
      meetingApproximateTime:
        stringValue(formData, "meetingApproximateTime") || undefined,
      cancellationNoticeProvided:
        stringValue(formData, "cancellationNoticeProvided") === ""
          ? undefined
          : stringValue(formData, "cancellationNoticeProvided") === "true",
      cancellationNoticeTiming:
        stringValue(formData, "cancellationNoticeTiming") || undefined,
      reporterAttemptedContact:
        stringValue(formData, "reporterAttemptedContact") === ""
          ? undefined
          : stringValue(formData, "reporterAttemptedContact") === "true",
      explanation: stringValue(formData, "explanation") || undefined,
      mismatchFields,
    },
  });
  const result = await submitMemberReport({
    actorUserId: session.user.id,
    report: parsed,
  });
  redirect(`/introductions/${parsed.proposalId}/safety/report/${result.reportId}?submitted=true`);
}

export async function blockIntroductionPairAction(formData: FormData) {
  const session = await requireRole(["member"]);
  const parsed = pairBlockSchema.parse({
    proposalId: stringValue(formData, "proposalId"),
    sourceReferenceId: stringValue(formData, "sourceReferenceId") || undefined,
  });
  await blockOwnIntroductionPair({
    actorUserId: session.user.id,
    proposalId: parsed.proposalId,
    ...(parsed.sourceReferenceId
      ? { sourceReferenceId: parsed.sourceReferenceId }
      : {}),
  });
  redirect(`/introductions/${parsed.proposalId}?result=blocked`);
}

export async function transitionModerationCaseAction(formData: FormData) {
  const session = await requireRole(["operator", "admin"]);
  const parsed = moderationTransitionSchema.parse({
    caseId: stringValue(formData, "caseId"),
    toStatus: stringValue(formData, "toStatus"),
    note: stringValue(formData, "note"),
    assignToUserId: stringValue(formData, "assignToUserId") || undefined,
  });
  await transitionModerationCaseAsStaff({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    caseId: parsed.caseId,
    toStatus: parsed.toStatus,
    note: parsed.note,
    ...(parsed.assignToUserId
      ? { assignToUserId: parsed.assignToUserId }
      : {}),
  });
  redirect(`/admin/safety/cases/${parsed.caseId}?result=transitioned`);
}

export async function addModerationCaseNoteAction(formData: FormData) {
  const session = await requireRole(["operator", "admin"]);
  const parsed = moderationNoteSchema.parse({
    caseId: stringValue(formData, "caseId"),
    note: stringValue(formData, "note"),
    memberVisible: checked(formData, "memberVisible"),
  });
  await addModerationCaseNote({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    ...parsed,
  });
  redirect(`/admin/safety/cases/${parsed.caseId}?result=noted`);
}

export async function applySanctionAction(formData: FormData) {
  const session = await requireRole(["admin"]);
  const parsed = sanctionSchema.parse({
    caseId: stringValue(formData, "caseId") || undefined,
    targetUserId: stringValue(formData, "targetUserId"),
    targetProfileId: stringValue(formData, "targetProfileId"),
    action: stringValue(formData, "action"),
    reason: stringValue(formData, "reason"),
    expiresAt: stringValue(formData, "expiresAt") || undefined,
  });
  await applySanctionAsAdmin({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    targetUserId: parsed.targetUserId,
    targetProfileId: parsed.targetProfileId,
    action: parsed.action,
    reason: parsed.reason,
    ...(parsed.caseId ? { caseId: parsed.caseId } : {}),
    ...(parsed.expiresAt ? { expiresAt: parsed.expiresAt } : {}),
  });
  redirect(`/admin/safety/cases/${parsed.caseId ?? ""}?result=sanctioned`);
}

export async function reverseSanctionAction(formData: FormData) {
  const session = await requireRole(["admin"]);
  const parsed = sanctionReversalSchema.parse({
    sanctionId: stringValue(formData, "sanctionId"),
    reason: stringValue(formData, "reason"),
  });
  await reverseSanctionAsAdmin({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    ...parsed,
  });
  redirect("/admin/safety/sanctions?result=reversed");
}

export async function validateReportId(value: string) {
  return z.string().uuid().parse(value);
}

export async function uploadReportEvidenceAction(formData: FormData) {
  requireEnabledFeature("safetyEvidenceUpload");
  const session = await requireRole(["member"]);
  const reportId = z
    .string()
    .uuid()
    .parse(stringValue(formData, "reportId"));
  const file = formData.get("evidence");
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("EVIDENCE_FILE_REQUIRED");
  }
  await uploadReportEvidence({
    actorUserId: session.user.id,
    reportId,
    bytes: new Uint8Array(await file.arrayBuffer()),
    declaredContentType: file.type,
  });
  redirect(
    `/introductions/${stringValue(formData, "proposalId")}/safety/report/${reportId}?result=evidence-uploaded`,
  );
}
