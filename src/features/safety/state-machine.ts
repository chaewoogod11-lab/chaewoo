export const moderationCaseStatuses = [
  "new",
  "triaged",
  "awaiting_information",
  "under_review",
  "action_required",
  "resolved",
  "dismissed",
  "escalated",
  "reopened",
] as const;

export type ModerationCaseStatus = (typeof moderationCaseStatuses)[number];

const transitions: Record<ModerationCaseStatus, Set<ModerationCaseStatus>> = {
  new: new Set(["triaged", "escalated"]),
  triaged: new Set([
    "awaiting_information",
    "under_review",
    "action_required",
    "dismissed",
    "escalated",
  ]),
  awaiting_information: new Set([
    "under_review",
    "action_required",
    "dismissed",
    "escalated",
  ]),
  under_review: new Set([
    "awaiting_information",
    "action_required",
    "resolved",
    "dismissed",
    "escalated",
  ]),
  action_required: new Set(["under_review", "resolved", "escalated"]),
  resolved: new Set(["reopened"]),
  dismissed: new Set(["reopened"]),
  escalated: new Set(["under_review", "action_required", "resolved"]),
  reopened: new Set([
    "triaged",
    "awaiting_information",
    "under_review",
    "action_required",
    "escalated",
  ]),
};

export function transitionModerationCase(
  from: ModerationCaseStatus,
  to: ModerationCaseStatus,
): ModerationCaseStatus {
  if (!transitions[from].has(to)) {
    throw new Error(`INVALID_MODERATION_TRANSITION:${from}:${to}`);
  }
  return to;
}

export type SanctionStatus = "active" | "expired" | "reversed";

export function expireSanction(status: SanctionStatus): SanctionStatus {
  if (status === "expired") return status;
  if (status !== "active") {
    throw new Error(`INVALID_SANCTION_TRANSITION:${status}:expire`);
  }
  return "expired";
}

export function reverseSanction(status: SanctionStatus): SanctionStatus {
  if (status === "reversed") return status;
  if (status !== "active") {
    throw new Error(`INVALID_SANCTION_TRANSITION:${status}:reverse`);
  }
  return "reversed";
}
