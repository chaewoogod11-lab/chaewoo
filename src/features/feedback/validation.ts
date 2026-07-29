import { z } from "zod";

import { feedbackCheckpoints } from "./types";

const optionalRating = z.coerce.number().int().min(1).max(5).optional();
const optionalComment = z.string().trim().max(2000).optional();

const sharedQualityFields = {
  profileMatchRating: optionalRating,
  operatorReasonRating: optionalRating,
  conversationFitRating: optionalRating,
  lifestyleFitRating: optionalRating,
  nextIntroductionImprovement: optionalComment,
};

export const initialConversationFeedbackSchema = z.object({
  checkpoint: z.literal("initial_conversation"),
  conversationStatus: z.enum([
    "contact_started",
    "not_contacted",
    "conversation_natural",
    "conversation_stopped",
    "uncomfortable",
  ]),
  ...sharedQualityFields,
});

export const firstMeetingFeedbackSchema = z.object({
  checkpoint: z.literal("first_meeting"),
  meetingStatus: z.enum([
    "not_met",
    "planned",
    "met",
    "cancelled",
    "no_show",
  ]),
  ...sharedQualityFields,
});

export const relationshipOutcomeFeedbackSchema = z.object({
  checkpoint: z.literal("relationship_outcome"),
  relationshipOutcome: z.enum([
    "want_second_date",
    "learn_more",
    "not_romantic",
    "ended_contact",
    "started_relationship",
    "prefer_not_to_answer",
  ]),
  ...sharedQualityFields,
});

export const feedbackAnswersSchema = z.discriminatedUnion("checkpoint", [
  initialConversationFeedbackSchema,
  firstMeetingFeedbackSchema,
  relationshipOutcomeFeedbackSchema,
]);

export const feedbackSubmissionSchema = z.object({
  requestId: z.string().uuid(),
  answers: feedbackAnswersSchema,
});

export const feedbackSkipSchema = z.object({
  requestId: z.string().uuid(),
  checkpoint: z.enum(feedbackCheckpoints),
});

export type FeedbackAnswers = z.infer<typeof feedbackAnswersSchema>;
