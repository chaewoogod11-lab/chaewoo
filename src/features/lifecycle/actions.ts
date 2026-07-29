"use server";

import { redirect } from "next/navigation";

import { requireRole } from "@/features/auth/guard";
import { requireEnabledFeature } from "@/config/product";

import {
  requestOwnDataExport,
  requestOwnDeletion,
} from "./repository";
import {
  deletionRequestSchema,
  exportRequestSchema,
} from "./validation";

function stringValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function requestDeletionAction(formData: FormData) {
  requireEnabledFeature("accountDeletion");
  const session = await requireRole(["member"]);
  const parsed = deletionRequestSchema.parse({
    reason: stringValue(formData, "reason") || undefined,
    confirmation: stringValue(formData, "confirmation"),
  });
  await requestOwnDeletion({
    actorUserId: session.user.id,
    ...(parsed.reason ? { reason: parsed.reason } : {}),
  });
  redirect("/settings/delete-account?result=requested");
}

export async function requestDataExportAction(formData: FormData) {
  requireEnabledFeature("dataExport");
  const session = await requireRole(["member"]);
  exportRequestSchema.parse({
    confirmation: stringValue(formData, "confirmation"),
  });
  await requestOwnDataExport({ actorUserId: session.user.id });
  redirect("/settings/data-export?result=queued");
}
