import { describe, expect, it } from "vitest";

import {
  applyParticipantResponse,
  cancelProposal,
  expireProposal,
  markReady,
  markSent,
} from "./state-machine";

const now = new Date("2026-07-28T00:00:00Z");
const later = new Date("2026-07-31T00:00:00Z");

describe("proposal state machine", () => {
  it("moves draft to ready and ready to sent only", () => {
    expect(markReady("draft")).toBe("ready");
    expect(markSent("ready")).toBe("sent");
    expect(() => markSent("draft")).toThrow("PROPOSAL_TRANSITION_INVALID");
  });

  it("keeps one acceptance waiting", () => {
    expect(
      applyParticipantResponse({
        status: "sent",
        ownResponse: "pending",
        otherResponse: "pending",
        response: "accepted",
        expiresAt: later,
        now,
      }),
    ).toEqual({
      nextStatus: "sent",
      ownResponse: "accepted",
      releaseParticipants: false,
    });
  });

  it("makes two acceptances mutually accepted", () => {
    const result = applyParticipantResponse({
        status: "sent",
        ownResponse: "pending",
        otherResponse: "accepted",
        response: "accepted",
        expiresAt: later,
        now,
      });
    expect(result.nextStatus).toBe("mutually_accepted");
    expect(result.releaseParticipants).toBe(false);
  });

  it("closes on one decline without attribution", () => {
    const result = applyParticipantResponse({
      status: "sent",
      ownResponse: "pending",
      otherResponse: "pending",
      response: "declined",
      expiresAt: later,
      now,
    });
    expect(result.nextStatus).toBe("declined");
    expect(result.releaseParticipants).toBe(true);
  });

  it("rejects draft, cancelled, duplicate, and expired responses", () => {
    expect(() =>
      applyParticipantResponse({
        status: "draft",
        ownResponse: "pending",
        otherResponse: "pending",
        response: "accepted",
        expiresAt: later,
        now,
      }),
    ).toThrow("PROPOSAL_NOT_RESPONDABLE");
    expect(() =>
      applyParticipantResponse({
        status: "cancelled",
        ownResponse: "pending",
        otherResponse: "pending",
        response: "accepted",
        expiresAt: later,
        now,
      }),
    ).toThrow("PROPOSAL_NOT_RESPONDABLE");
    expect(() =>
      applyParticipantResponse({
        status: "sent",
        ownResponse: "accepted",
        otherResponse: "pending",
        response: "accepted",
        expiresAt: later,
        now,
      }),
    ).toThrow("PROPOSAL_ALREADY_RESPONDED");
    expect(() =>
      applyParticipantResponse({
        status: "sent",
        ownResponse: "pending",
        otherResponse: "pending",
        response: "accepted",
        expiresAt: now,
        now,
      }),
    ).toThrow("PROPOSAL_EXPIRED");
  });

  it("expires and cancels only valid active states", () => {
    expect(expireProposal("sent")).toBe("expired");
    expect(() => expireProposal("declined")).toThrow(
      "PROPOSAL_TRANSITION_INVALID",
    );
    expect(cancelProposal("sent", "운영 안전 확인을 위해 소개를 취소합니다.")).toBe(
      "cancelled",
    );
  });
});
