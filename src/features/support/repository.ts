import "server-only";

import { randomUUID } from "node:crypto";

import { and, desc, eq, ne } from "drizzle-orm";

import { db } from "@/db/client";
import {
  auditEvent,
  notification,
  notificationOutbox,
  supportMessage,
  supportRequest,
} from "@/db/schema";
import type { AppRole } from "@/features/auth/guard";
import { isStaffRole } from "@/features/profile/policy";

import {
  transitionSupportRequest,
  type SupportStatus,
} from "./state-machine";

export async function createOwnSupportRequest(input: {
  actorUserId: string;
  category: string;
  subject: string;
  message: string;
}) {
  return db.transaction(async (tx) => {
    const requestId = randomUUID();
    await tx.insert(supportRequest).values({
      id: requestId,
      userId: input.actorUserId,
      category: input.category,
      subject: input.subject,
    });
    await tx.insert(supportMessage).values({
      id: randomUUID(),
      requestId,
      authorUserId: input.actorUserId,
      authorRole: "member",
      kind: "member_message",
      body: input.message,
    });
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      actorKind: "user",
      action: "support.submitted",
      targetType: "support",
      targetId: requestId,
      metadata: { category: input.category },
    });
    return requestId;
  });
}

export async function listOwnSupportRequests(actorUserId: string) {
  return db
    .select()
    .from(supportRequest)
    .where(eq(supportRequest.userId, actorUserId))
    .orderBy(desc(supportRequest.updatedAt));
}

export async function getOwnSupportRequest(
  actorUserId: string,
  requestId: string,
) {
  const request = await db.query.supportRequest.findFirst({
    where: and(
      eq(supportRequest.id, requestId),
      eq(supportRequest.userId, actorUserId),
    ),
  });
  if (!request) return null;
  const messages = await db
    .select()
    .from(supportMessage)
    .where(
      and(
        eq(supportMessage.requestId, request.id),
        ne(supportMessage.kind, "internal_note"),
      ),
    )
    .orderBy(supportMessage.createdAt);
  return { request, messages };
}

export async function addOwnSupportMessage(input: {
  actorUserId: string;
  requestId: string;
  message: string;
}) {
  return db.transaction(async (tx) => {
    const request = await tx.query.supportRequest.findFirst({
      where: and(
        eq(supportRequest.id, input.requestId),
        eq(supportRequest.userId, input.actorUserId),
      ),
    });
    if (!request || request.status === "closed") {
      throw new Error("SUPPORT_REQUEST_NOT_FOUND");
    }
    await tx.insert(supportMessage).values({
      id: randomUUID(),
      requestId: request.id,
      authorUserId: input.actorUserId,
      authorRole: "member",
      kind: "member_message",
      body: input.message,
    });
    if (request.status === "waiting_for_member") {
      await tx
        .update(supportRequest)
        .set({ status: "in_review" })
        .where(eq(supportRequest.id, request.id));
    }
  });
}

export async function listSupportRequestsForStaff(actorRole: AppRole) {
  if (!isStaffRole(actorRole)) throw new Error("STAFF_REQUIRED");
  return db
    .select()
    .from(supportRequest)
    .orderBy(desc(supportRequest.updatedAt))
    .limit(300);
}

export async function getSupportRequestForStaff(
  actorRole: AppRole,
  requestId: string,
) {
  if (!isStaffRole(actorRole)) throw new Error("STAFF_REQUIRED");
  const request = await db.query.supportRequest.findFirst({
    where: eq(supportRequest.id, requestId),
  });
  if (!request) return null;
  const messages = await db
    .select()
    .from(supportMessage)
    .where(eq(supportMessage.requestId, request.id))
    .orderBy(supportMessage.createdAt);
  return { request, messages };
}

export async function addStaffSupportMessage(input: {
  actorUserId: string;
  actorRole: AppRole;
  requestId: string;
  message: string;
  internal: boolean;
  nextStatus: SupportStatus;
}) {
  if (!isStaffRole(input.actorRole)) throw new Error("STAFF_REQUIRED");
  return db.transaction(async (tx) => {
    const request = await tx.query.supportRequest.findFirst({
      where: eq(supportRequest.id, input.requestId),
    });
    if (!request) throw new Error("SUPPORT_REQUEST_NOT_FOUND");
    const next = transitionSupportRequest(
      request.status as SupportStatus,
      input.nextStatus,
    );
    const messageId = randomUUID();
    await tx.insert(supportMessage).values({
      id: messageId,
      requestId: request.id,
      authorUserId: input.actorUserId,
      authorRole: input.actorRole,
      kind: input.internal ? "internal_note" : "staff_reply",
      body: input.message,
    });
    await tx
      .update(supportRequest)
      .set({
        status: next,
        resolvedAt: next === "resolved" ? new Date() : null,
      })
      .where(eq(supportRequest.id, request.id));
    if (!input.internal) {
      const dedupeKey = `support:${request.id}:reply:${messageId}`;
      await tx
        .insert(notification)
        .values({
          id: randomUUID(),
          userId: request.userId,
          type: "support_response_available",
          title: "지원 요청에 답변이 도착했어요",
          body: "앱에서 지원팀의 답변을 확인해주세요.",
          dedupeKey,
        })
        .onConflictDoNothing();
      await tx
        .insert(notificationOutbox)
        .values({
          id: randomUUID(),
          userId: request.userId,
          eventType: "support_response_available",
          dedupeKey,
          payload: {},
          status: "disabled",
        })
        .onConflictDoNothing();
    }
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      actorKind: "user",
      action: input.internal ? "support.internal_note" : "support.staff_reply",
      targetType: "support",
      targetId: request.id,
      metadata: {
        fromStatus: request.status,
        toStatus: next,
        internal: input.internal,
      },
    });
  });
}
