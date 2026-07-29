"use server";

import { redirect } from "next/navigation";

import { requireRole } from "@/features/auth/guard";
import { requireDemoAccess } from "@/features/demo/access";

import {
  createFounderReviewItem,
  updateFounderReviewStatus,
} from "./repository";

function value(formData: FormData, key: string): string {
  const item = formData.get(key);
  return typeof item === "string" ? item : "";
}

export async function createFounderReviewAction(formData: FormData) {
  requireDemoAccess();
  const session = await requireRole(["admin"]);
  await createFounderReviewItem(session.user.id, {
    route: value(formData, "route"),
    role: value(formData, "role"),
    scenario: value(formData, "scenario"),
    category: value(formData, "category"),
    observation: value(formData, "observation"),
    desiredChange: value(formData, "desiredChange"),
    priority: value(formData, "priority"),
    screenshotReference: value(formData, "screenshotReference"),
  });
  redirect("/dev/review?result=created");
}

export async function updateFounderReviewStatusAction(formData: FormData) {
  requireDemoAccess();
  await requireRole(["admin"]);
  await updateFounderReviewStatus({
    id: value(formData, "id"),
    status: value(formData, "status"),
  });
  redirect("/dev/review?result=updated");
}
