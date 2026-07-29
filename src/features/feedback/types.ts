export const feedbackCheckpoints = [
  "initial_conversation",
  "first_meeting",
  "relationship_outcome",
] as const;

export type FeedbackCheckpoint = (typeof feedbackCheckpoints)[number];

export type FeedbackRequestState = "pending" | "completed" | "skipped";
