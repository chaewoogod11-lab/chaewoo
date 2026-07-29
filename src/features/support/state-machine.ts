export type SupportStatus =
  | "submitted"
  | "in_review"
  | "waiting_for_member"
  | "resolved"
  | "closed";

const allowed: Record<SupportStatus, Set<SupportStatus>> = {
  submitted: new Set(["in_review", "waiting_for_member", "resolved", "closed"]),
  in_review: new Set(["waiting_for_member", "resolved", "closed"]),
  waiting_for_member: new Set(["in_review", "resolved", "closed"]),
  resolved: new Set(["in_review", "closed"]),
  closed: new Set(),
};

export function transitionSupportRequest(
  from: SupportStatus,
  to: SupportStatus,
): SupportStatus {
  if (from === to) return to;
  if (!allowed[from].has(to)) {
    throw new Error(`INVALID_SUPPORT_TRANSITION:${from}:${to}`);
  }
  return to;
}
