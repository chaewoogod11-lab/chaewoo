"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import { recordAnalyticsEventSafely } from "@/features/analytics/repository";

import { skipOwnFeedback, submitOwnFeedback } from "./repository";
import {
  feedbackAnswersSchema,
  feedbackSkipSchema,
} from "./validation";

function stringValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function optionalRating(formData: FormData, key: string) {
  const value = stringValue(formData, key);
  return value ? Number(value) : undefined;
}

export async function submitFeedbackAction(formData: FormData) {
  const session = await requireRole(["member"]);
  const checkpoint = stringValue(formData, "checkpoint");
  const common = {
    checkpoint,
    profileMatchRating: optionalRating(formData, "profileMatchRating"),
    operatorReasonRating: optionalRating(formData, "operatorReasonRating"),
    conversationFitRating: optionalRating(formData, "conversationFitRating"),
    lifestyleFitRating: optionalRating(formData, "lifestyleFitRating"),
    nextIntroductionImprovement: stringValue(
      formData,
      "nextIntroductionImprovement",
    ),
  };
  const answers = feedbackAnswersSchema.parse({
    ...common,
    ...(checkpoint === "initial_conversation"
      ? { conversationStatus: stringValue(formData, "conversationStatus") }
      : {}),
    ...(checkpoint === "first_meeting"
      ? { meetingStatus: stringValue(formData, "meetingStatus") }
      : {}),
    ...(checkpoint === "relationship_outcome"
      ? {
          relationshipOutcome: stringValue(formData, "relationshipOutcome"),
        }
      : {}),
  });
  const requestId = z.string().uuid().parse(stringValue(formData, "requestId"));
  await submitOwnFeedback({
    actorUserId: session.user.id,
    requestId,
    answers,
  });
  await recordAnalyticsEventSafely({
    eventName: "feedback_submitted",
    userId: session.user.id,
    route: "/feedback",
    properties: { checkpoint },
  });
  redirect("/feedback?result=saved");
}

export async function skipFeedbackAction(formData: FormData) {
  const session = await requireRole(["member"]);
  const parsed = feedbackSkipSchema.parse({
    requestId: stringValue(formData, "requestId"),
    checkpoint: stringValue(formData, "checkpoint"),
  });
  await skipOwnFeedback({
    actorUserId: session.user.id,
    requestId: parsed.requestId,
  });
  redirect("/feedback?result=skipped");
}
