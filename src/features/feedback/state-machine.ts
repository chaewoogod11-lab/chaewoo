import type { FeedbackRequestState } from "./types";

export type FeedbackRequestEvent = "submit" | "skip" | "revise";

export function transitionFeedbackRequest(
  state: FeedbackRequestState,
  event: FeedbackRequestEvent,
): FeedbackRequestState {
  if (event === "revise") {
    if (state !== "completed") {
      throw new Error(`INVALID_FEEDBACK_TRANSITION:${state}:${event}`);
    }
    return "completed";
  }
  if (state !== "pending") {
    throw new Error(`INVALID_FEEDBACK_TRANSITION:${state}:${event}`);
  }
  return event === "submit" ? "completed" : "skipped";
}
