export type ProposalStatus =
  | "draft"
  | "ready"
  | "sent"
  | "mutually_accepted"
  | "declined"
  | "expired"
  | "cancelled";

export type ParticipantResponse = "pending" | "accepted" | "declined";

export function markReady(current: ProposalStatus): "ready" {
  if (current !== "draft") throw new Error("PROPOSAL_TRANSITION_INVALID");
  return "ready";
}

export function markSent(current: ProposalStatus): "sent" {
  if (current !== "ready") throw new Error("PROPOSAL_TRANSITION_INVALID");
  return "sent";
}

export function applyParticipantResponse(input: {
  status: ProposalStatus;
  ownResponse: ParticipantResponse;
  otherResponse: ParticipantResponse;
  response: Exclude<ParticipantResponse, "pending">;
  expiresAt: Date;
  now: Date;
}): {
  nextStatus: ProposalStatus;
  ownResponse: Exclude<ParticipantResponse, "pending">;
  releaseParticipants: boolean;
} {
  if (input.status !== "sent") {
    throw new Error("PROPOSAL_NOT_RESPONDABLE");
  }
  if (input.now >= input.expiresAt) {
    throw new Error("PROPOSAL_EXPIRED");
  }
  if (input.ownResponse !== "pending") {
    throw new Error("PROPOSAL_ALREADY_RESPONDED");
  }
  if (input.response === "declined") {
    return {
      nextStatus: "declined",
      ownResponse: "declined",
      releaseParticipants: true,
    };
  }
  if (input.otherResponse === "accepted") {
    return {
      nextStatus: "mutually_accepted",
      ownResponse: "accepted",
      releaseParticipants: false,
    };
  }
  return {
    nextStatus: "sent",
    ownResponse: "accepted",
    releaseParticipants: false,
  };
}

export function expireProposal(current: ProposalStatus): "expired" {
  if (current !== "sent") throw new Error("PROPOSAL_TRANSITION_INVALID");
  return "expired";
}

export function cancelProposal(
  current: ProposalStatus,
  reason: string,
): "cancelled" {
  if (!["draft", "ready", "sent"].includes(current) || reason.trim().length < 10) {
    throw new Error("PROPOSAL_TRANSITION_INVALID");
  }
  return "cancelled";
}
