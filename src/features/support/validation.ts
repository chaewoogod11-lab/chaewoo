import { z } from "zod";

export const supportCategories = [
  "payment_and_refund",
  "contact_release",
  "profile_and_verification",
  "introduction_result",
  "report_and_safety",
  "privacy_and_deletion",
  "other",
] as const;

export const supportStatuses = [
  "submitted",
  "in_review",
  "waiting_for_member",
  "resolved",
  "closed",
] as const;

export const supportRequestSchema = z.object({
  category: z.enum(supportCategories),
  subject: z.string().trim().min(5).max(200),
  message: z.string().trim().min(5).max(5000),
});

export const supportMemberMessageSchema = z.object({
  requestId: z.string().uuid(),
  message: z.string().trim().min(5).max(5000),
});

export const supportStaffMessageSchema = z.object({
  requestId: z.string().uuid(),
  message: z.string().trim().min(5).max(5000),
  internal: z.boolean().default(false),
  nextStatus: z.enum(supportStatuses),
});
