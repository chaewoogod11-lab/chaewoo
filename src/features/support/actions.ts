"use server";

import { redirect } from "next/navigation";

import { requireRole } from "@/features/auth/guard";

import {
  addOwnSupportMessage,
  addStaffSupportMessage,
  createOwnSupportRequest,
} from "./repository";
import {
  supportMemberMessageSchema,
  supportRequestSchema,
  supportStaffMessageSchema,
} from "./validation";

function stringValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function createSupportRequestAction(formData: FormData) {
  const session = await requireRole(["member"]);
  const parsed = supportRequestSchema.parse({
    category: stringValue(formData, "category"),
    subject: stringValue(formData, "subject"),
    message: stringValue(formData, "message"),
  });
  const requestId = await createOwnSupportRequest({
    actorUserId: session.user.id,
    ...parsed,
  });
  redirect(`/support/${requestId}?result=submitted`);
}

export async function addSupportMessageAction(formData: FormData) {
  const session = await requireRole(["member"]);
  const parsed = supportMemberMessageSchema.parse({
    requestId: stringValue(formData, "requestId"),
    message: stringValue(formData, "message"),
  });
  await addOwnSupportMessage({
    actorUserId: session.user.id,
    ...parsed,
  });
  redirect(`/support/${parsed.requestId}?result=sent`);
}

export async function addStaffSupportMessageAction(formData: FormData) {
  const session = await requireRole(["operator", "admin"]);
  const parsed = supportStaffMessageSchema.parse({
    requestId: stringValue(formData, "requestId"),
    message: stringValue(formData, "message"),
    internal: formData.get("internal") === "on",
    nextStatus: stringValue(formData, "nextStatus"),
  });
  await addStaffSupportMessage({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    ...parsed,
  });
  redirect(`/admin/support/${parsed.requestId}?result=updated`);
}
