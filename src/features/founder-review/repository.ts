import "server-only";

import { randomUUID } from "node:crypto";

import { asc, desc, eq, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { founderReviewItem } from "@/db/schema";

import { buildFounderFeedbackMarkdown } from "./markdown";
import {
  founderReviewInputSchema,
  founderReviewStatusSchema,
} from "./validation";

export async function createFounderReviewItem(
  actorUserId: string,
  untrustedInput: unknown,
): Promise<string> {
  const input = founderReviewInputSchema.parse(untrustedInput);
  const id = randomUUID();
  await db.insert(founderReviewItem).values({
    id,
    ...input,
    createdByUserId: actorUserId,
  });
  return id;
}

export async function updateFounderReviewStatus(
  untrustedInput: unknown,
): Promise<void> {
  const input = founderReviewStatusSchema.parse(untrustedInput);
  const [updated] = await db
    .update(founderReviewItem)
    .set({ status: input.status, updatedAt: new Date() })
    .where(eq(founderReviewItem.id, input.id))
    .returning({ id: founderReviewItem.id });
  if (!updated) throw new Error("FOUNDER_REVIEW_NOT_FOUND");
}

export async function listFounderReviewItems() {
  return db
    .select()
    .from(founderReviewItem)
    .orderBy(
      sql`case ${founderReviewItem.priority} when 'critical' then 1 when 'high' then 2 when 'medium' then 3 else 4 end`,
      desc(founderReviewItem.createdAt),
    );
}

export async function exportFounderReviewMarkdown(): Promise<string> {
  const items = await db
    .select({
      route: founderReviewItem.route,
      role: founderReviewItem.role,
      scenario: founderReviewItem.scenario,
      category: founderReviewItem.category,
      observation: founderReviewItem.observation,
      desiredChange: founderReviewItem.desiredChange,
      priority: founderReviewItem.priority,
      screenshotReference: founderReviewItem.screenshotReference,
      status: founderReviewItem.status,
      createdAt: founderReviewItem.createdAt,
    })
    .from(founderReviewItem)
    .orderBy(asc(founderReviewItem.createdAt));
  return buildFounderFeedbackMarkdown(
    items as Parameters<typeof buildFounderFeedbackMarkdown>[0],
  );
}
