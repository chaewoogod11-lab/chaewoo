import type { AppRole } from "@/features/auth/guard";

export type SanctionAction =
  | "warning"
  | "matching_pause"
  | "temporary_suspension"
  | "permanent_ban"
  | "profile_changes_required"
  | "payment_or_support_review"
  | "no_action";

export function canViewSafetyQueue(role: AppRole): boolean {
  return role === "operator" || role === "admin";
}

export function canApplySanction(
  role: AppRole,
  action: SanctionAction,
): boolean {
  if (role !== "admin") return false;
  return [
    "warning",
    "matching_pause",
    "temporary_suspension",
    "permanent_ban",
    "profile_changes_required",
    "payment_or_support_review",
    "no_action",
  ].includes(action);
}

export function canReverseSanction(role: AppRole): boolean {
  return role === "admin";
}

export function shouldMarkUrgent(input: {
  category: string;
  currentlyUnsafe: boolean;
}): boolean {
  return (
    input.currentlyUnsafe ||
    input.category === "physical_threat_or_emergency" ||
    input.category === "insult_or_threat"
  );
}
