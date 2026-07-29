"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";

import { retryOperationalJobAsAdmin } from "./repository";

export async function retryOperationalJobAction(formData: FormData) {
  const session = await requireRole(["admin"]);
  const jobId = z.string().uuid().parse(formData.get("jobId"));
  const reason = z.string().trim().min(10).max(1000).parse(formData.get("reason"));
  await retryOperationalJobAsAdmin({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    jobId,
    reason,
  });
  redirect("/admin/operations?result=retried");
}
