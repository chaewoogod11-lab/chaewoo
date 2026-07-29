import "server-only";

import { randomUUID } from "node:crypto";

import { and, desc, eq, lte, sql } from "drizzle-orm";

import { db } from "@/db/client";
import {
  auditEvent,
  feedbackRequest,
  feedbackRevision,
  introductionFeedback,
  notification,
  notificationOutbox,
} from "@/db/schema";
import type { AppRole } from "@/features/auth/guard";
import { isStaffRole } from "@/features/profile/policy";

import { transitionFeedbackRequest } from "./state-machine";
import type { FeedbackRequestState } from "./types";
import {
  feedbackAnswersSchema,
  type FeedbackAnswers,
} from "./validation";

type DatabaseTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

function operatorSafeAnswers(answers: Record<string, unknown>) {
  const allowed = [
    "checkpoint",
    "conversationStatus",
    "meetingStatus",
    "relationshipOutcome",
    "profileMatchRating",
    "operatorReasonRating",
    "conversationFitRating",
    "lifestyleFitRating",
    "nextIntroductionImprovement",
  ];
  return Object.fromEntries(
    allowed
      .filter((key) => key in answers)
      .map((key) => [key, answers[key]]),
  );
}

export async function listOwnFeedbackRequests(
  actorUserId: string,
  now = new Date(),
) {
  const rows = await db
    .select({
      request: feedbackRequest,
      feedbackId: introductionFeedback.id,
      revisionNumber: introductionFeedback.currentRevisionNumber,
      answers: feedbackRevision.answers,
    })
    .from(feedbackRequest)
    .leftJoin(
      introductionFeedback,
      eq(introductionFeedback.requestId, feedbackRequest.id),
    )
    .leftJoin(
      feedbackRevision,
      and(
        eq(feedbackRevision.feedbackId, introductionFeedback.id),
        eq(
          feedbackRevision.revisionNumber,
          introductionFeedback.currentRevisionNumber,
        ),
      ),
    )
    .where(eq(feedbackRequest.userId, actorUserId))
    .orderBy(desc(feedbackRequest.dueAt));
  return rows.map((row) => ({
    ...row,
    due: row.request.dueAt <= now,
  }));
}

export async function getOwnFeedbackRequest(
  actorUserId: string,
  requestId: string,
) {
  const rows = await listOwnFeedbackRequests(actorUserId);
  return rows.find((row) => row.request.id === requestId) ?? null;
}

export async function submitOwnFeedback(input: {
  actorUserId: string;
  requestId: string;
  answers: FeedbackAnswers;
  now?: Date;
}) {
  const parsed = feedbackAnswersSchema.parse(input.answers);
  const now = input.now ?? new Date();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from feedback_request where id = ${input.requestId} for update`,
    );
    const request = await tx.query.feedbackRequest.findFirst({
      where: and(
        eq(feedbackRequest.id, input.requestId),
        eq(feedbackRequest.userId, input.actorUserId),
      ),
    });
    if (!request) throw new Error("FEEDBACK_REQUEST_NOT_FOUND");
    if (request.checkpoint !== parsed.checkpoint) {
      throw new Error("FEEDBACK_CHECKPOINT_MISMATCH");
    }
    if (request.dueAt > now) throw new Error("FEEDBACK_NOT_DUE");
    const existing = await tx.query.introductionFeedback.findFirst({
      where: eq(introductionFeedback.requestId, request.id),
    });
    const event = existing ? "revise" : "submit";
    const nextState = transitionFeedbackRequest(
      request.state as FeedbackRequestState,
      event,
    );
    const feedbackId = existing?.id ?? randomUUID();
    const revisionNumber = existing
      ? existing.currentRevisionNumber + 1
      : 1;
    if (!existing) {
      await tx.insert(introductionFeedback).values({
        id: feedbackId,
        requestId: request.id,
        connectionId: request.connectionId,
        proposalId: request.proposalId,
        participantProfileId: request.participantProfileId,
        userId: input.actorUserId,
        currentRevisionNumber: revisionNumber,
        submittedAt: now,
      });
    } else {
      await tx
        .update(introductionFeedback)
        .set({ currentRevisionNumber: revisionNumber, submittedAt: now })
        .where(eq(introductionFeedback.id, existing.id));
    }
    await tx.insert(feedbackRevision).values({
      id: randomUUID(),
      feedbackId,
      revisionNumber,
      answers: parsed,
      createdByUserId: input.actorUserId,
      createdAt: now,
    });
    await tx
      .update(feedbackRequest)
      .set({
        state: nextState,
        completedAt: now,
        skippedAt: null,
      })
      .where(eq(feedbackRequest.id, request.id));
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      actorKind: "user",
      action: existing ? "feedback.revised" : "feedback.submitted",
      targetType: "feedback",
      targetId: feedbackId,
      metadata: {
        requestId: request.id,
        checkpoint: request.checkpoint,
        revisionNumber,
      },
    });
    return { feedbackId, revisionNumber };
  });
}

export async function skipOwnFeedback(input: {
  actorUserId: string;
  requestId: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from feedback_request where id = ${input.requestId} for update`,
    );
    const request = await tx.query.feedbackRequest.findFirst({
      where: and(
        eq(feedbackRequest.id, input.requestId),
        eq(feedbackRequest.userId, input.actorUserId),
      ),
    });
    if (!request) throw new Error("FEEDBACK_REQUEST_NOT_FOUND");
    if (request.dueAt > now) throw new Error("FEEDBACK_NOT_DUE");
    const state = transitionFeedbackRequest(
      request.state as FeedbackRequestState,
      "skip",
    );
    await tx
      .update(feedbackRequest)
      .set({ state, skippedAt: now })
      .where(eq(feedbackRequest.id, request.id));
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      actorKind: "user",
      action: "feedback.skipped",
      targetType: "feedback",
      targetId: request.id,
      metadata: { checkpoint: request.checkpoint },
    });
  });
}

export async function listFeedbackForStaff(input: {
  actorRole: AppRole;
  proposalId?: string;
}) {
  if (!isStaffRole(input.actorRole)) throw new Error("STAFF_REQUIRED");
  const rows = await db
    .select({
      requestId: feedbackRequest.id,
      proposalId: feedbackRequest.proposalId,
      participantProfileId: feedbackRequest.participantProfileId,
      checkpoint: feedbackRequest.checkpoint,
      state: feedbackRequest.state,
      dueAt: feedbackRequest.dueAt,
      submittedAt: introductionFeedback.submittedAt,
      answers: feedbackRevision.answers,
    })
    .from(feedbackRequest)
    .leftJoin(
      introductionFeedback,
      eq(introductionFeedback.requestId, feedbackRequest.id),
    )
    .leftJoin(
      feedbackRevision,
      and(
        eq(feedbackRevision.feedbackId, introductionFeedback.id),
        eq(
          feedbackRevision.revisionNumber,
          introductionFeedback.currentRevisionNumber,
        ),
      ),
    )
    .where(
      input.proposalId
        ? eq(feedbackRequest.proposalId, input.proposalId)
        : undefined,
    )
    .orderBy(desc(feedbackRequest.dueAt));
  return rows.map((row) => ({
    ...row,
    answers: row.answers ? operatorSafeAnswers(row.answers) : null,
  }));
}

export async function deliverDueFeedbackReminder(
  tx: DatabaseTransaction,
  input: { requestId: string; now: Date },
) {
  const request = await tx.query.feedbackRequest.findFirst({
    where: and(
      eq(feedbackRequest.id, input.requestId),
      eq(feedbackRequest.state, "pending"),
      lte(feedbackRequest.dueAt, input.now),
    ),
  });
  if (!request) return false;
  const dedupeKey = `feedback:${request.id}:available`;
  await tx
    .insert(notification)
    .values({
      id: randomUUID(),
      userId: request.userId,
      proposalId: request.proposalId,
      type: "feedback_request_available",
      title: "소개 이후 경험을 천천히 알려주세요",
      body: "답변은 비공개이며, 원하지 않는 질문은 건너뛸 수 있습니다.",
      dedupeKey,
    })
    .onConflictDoNothing();
  await tx
    .insert(notificationOutbox)
    .values({
      id: randomUUID(),
      userId: request.userId,
      proposalId: request.proposalId,
      eventType: "feedback_request_available",
      dedupeKey,
      payload: { proposalId: request.proposalId },
      status: "disabled",
    })
    .onConflictDoNothing();
  await tx
    .update(feedbackRequest)
    .set({
      lastRemindedAt: input.now,
      reminderCount: sql`${feedbackRequest.reminderCount} + 1`,
    })
    .where(eq(feedbackRequest.id, request.id));
  return true;
}
