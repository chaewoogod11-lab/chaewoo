import "server-only";

import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";

import { getServerEnv } from "@/config/env";
import { db } from "@/db/client";
import {
  connectionParticipant,
  feedbackRequest,
  operationalJob,
} from "@/db/schema";

import type { FeedbackCheckpoint } from "./types";

type DatabaseTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function scheduleFeedbackRequestsInTransaction(
  tx: DatabaseTransaction,
  input: {
    connectionId: string;
    proposalId: string;
    releasedAt: Date;
  },
): Promise<number> {
  const env = getServerEnv();
  const checkpoints: Array<{
    checkpoint: FeedbackCheckpoint;
    hours: number;
  }> = [
    {
      checkpoint: "initial_conversation",
      hours: env.FEEDBACK_FIRST_CHECK_HOURS,
    },
    {
      checkpoint: "first_meeting",
      hours: env.FEEDBACK_SECOND_CHECK_HOURS,
    },
    {
      checkpoint: "relationship_outcome",
      hours: env.FEEDBACK_FINAL_CHECK_HOURS,
    },
  ];
  const participants = await tx
    .select({
      profileId: connectionParticipant.memberProfileId,
      userId: connectionParticipant.userId,
    })
    .from(connectionParticipant)
    .where(eq(connectionParticipant.connectionId, input.connectionId));
  let created = 0;
  for (const participant of participants) {
    for (const checkpoint of checkpoints) {
      const requestId = randomUUID();
      const dueAt = new Date(
        input.releasedAt.getTime() + checkpoint.hours * 3_600_000,
      );
      const inserted = await tx
        .insert(feedbackRequest)
        .values({
          id: requestId,
          connectionId: input.connectionId,
          proposalId: input.proposalId,
          participantProfileId: participant.profileId,
          userId: participant.userId,
          checkpoint: checkpoint.checkpoint,
          dueAt,
        })
        .onConflictDoNothing()
        .returning({ id: feedbackRequest.id });
      if (inserted.length === 0) continue;
      created += 1;
      await tx
        .insert(operationalJob)
        .values({
          id: randomUUID(),
          type: "feedback_reminder",
          dedupeKey: `feedback:${requestId}:due`,
          payload: { feedbackRequestId: requestId },
          runAfter: dueAt,
        })
        .onConflictDoNothing();
    }
  }
  return created;
}
