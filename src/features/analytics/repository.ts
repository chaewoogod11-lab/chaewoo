import "server-only";

import { randomUUID } from "node:crypto";

import { desc } from "drizzle-orm";

import { db } from "@/db/client";
import { analyticsEvent } from "@/db/schema";

import {
  analyticsEventInputSchema,
  type AnalyticsEventInput,
} from "./events";

export async function recordAnalyticsEvent(
  untrustedInput: AnalyticsEventInput,
): Promise<void> {
  const input = analyticsEventInputSchema.parse(untrustedInput);
  await db.insert(analyticsEvent).values({
    id: randomUUID(),
    eventName: input.eventName,
    userId: input.userId,
    route: input.route,
    properties: input.properties,
  });
}

export async function recordAnalyticsEventSafely(
  input: AnalyticsEventInput,
): Promise<void> {
  try {
    await recordAnalyticsEvent(input);
  } catch (error) {
    const code =
      error instanceof Error && error.message.includes("분석")
        ? "ANALYTICS_INPUT_REJECTED"
        : "ANALYTICS_WRITE_FAILED";
    console.warn(JSON.stringify({ event: "analytics.write_failed", code }));
  }
}

export async function listRecentAnalyticsEvents(limit = 100) {
  return db
    .select({
      id: analyticsEvent.id,
      eventName: analyticsEvent.eventName,
      userId: analyticsEvent.userId,
      route: analyticsEvent.route,
      properties: analyticsEvent.properties,
      occurredAt: analyticsEvent.occurredAt,
    })
    .from(analyticsEvent)
    .orderBy(desc(analyticsEvent.occurredAt))
    .limit(Math.min(Math.max(limit, 1), 200));
}
