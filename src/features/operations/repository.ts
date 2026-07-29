import "server-only";

import { randomUUID } from "node:crypto";
import os from "node:os";

import { and, desc, eq, inArray, lte, sql } from "drizzle-orm";

import { getServerEnv } from "@/config/env";
import { db } from "@/db/client";
import {
  auditEvent,
  dataExportRequest,
  feedbackRequest,
  notificationOutbox,
  operationalJob,
  paymentEvent,
  refundRequest,
} from "@/db/schema";
import {
  expireDueConnections,
  processRefundRequest,
} from "@/features/connection/repository";
import { deliverDueFeedbackReminder } from "@/features/feedback/repository";
import {
  processDataExport,
  runDataLifecycle,
} from "@/features/lifecycle/repository";
import { expireDueProposals } from "@/features/matching/repository";
import { expireDueSanctions } from "@/features/safety/repository";

import { afterJobFailure, retryDelayMs } from "./state-machine";

type OperationalJobType =
  | "feedback_reminder"
  | "proposal_expiration"
  | "connection_expiration"
  | "refund_reconciliation"
  | "payment_event_reconciliation"
  | "notification_delivery"
  | "sanction_expiration"
  | "lifecycle_scan"
  | "export_generation";

function hourBucket(now: Date): string {
  return now.toISOString().slice(0, 13);
}

function safeFailureCode(error: unknown): string {
  if (!(error instanceof Error)) return "UNKNOWN_OPERATION_FAILURE";
  const code = error.message.toUpperCase().replace(/[^A-Z0-9_]/g, "_");
  return code.slice(0, 120) || "UNKNOWN_OPERATION_FAILURE";
}

export async function enqueueOperationalJob(input: {
  type: OperationalJobType;
  dedupeKey: string;
  payload?: Record<string, unknown>;
  runAfter?: Date;
  maxAttempts?: number;
}) {
  const id = randomUUID();
  await db
    .insert(operationalJob)
    .values({
      id,
      type: input.type,
      dedupeKey: input.dedupeKey,
      payload: input.payload ?? {},
      runAfter: input.runAfter ?? new Date(),
      maxAttempts: input.maxAttempts ?? 5,
    })
    .onConflictDoNothing();
  return id;
}

export async function enqueueScheduledOperations(now = new Date()) {
  const bucket = hourBucket(now);
  await Promise.all([
    enqueueOperationalJob({
      type: "proposal_expiration",
      dedupeKey: `sweep:proposal-expiration:${bucket}`,
      runAfter: now,
    }),
    enqueueOperationalJob({
      type: "connection_expiration",
      dedupeKey: `sweep:connection-expiration:${bucket}`,
      runAfter: now,
    }),
    enqueueOperationalJob({
      type: "sanction_expiration",
      dedupeKey: `sweep:sanction-expiration:${bucket}`,
      runAfter: now,
    }),
    enqueueOperationalJob({
      type: "lifecycle_scan",
      dedupeKey: `sweep:lifecycle:${bucket}`,
      payload: { apply: false },
      runAfter: now,
    }),
  ]);
  const dueFeedback = await db
    .select({ id: feedbackRequest.id })
    .from(feedbackRequest)
    .where(
      and(
        eq(feedbackRequest.state, "pending"),
        lte(feedbackRequest.dueAt, now),
      ),
    )
    .limit(500);
  for (const request of dueFeedback) {
    await enqueueOperationalJob({
      type: "feedback_reminder",
      dedupeKey: `feedback:${request.id}:reminder:available`,
      payload: { requestId: request.id },
      runAfter: now,
    });
  }
  const refunds = await db
    .select({ id: refundRequest.id })
    .from(refundRequest)
    .where(inArray(refundRequest.status, ["requested", "failed"]))
    .limit(500);
  for (const refund of refunds) {
    await enqueueOperationalJob({
      type: "refund_reconciliation",
      dedupeKey: `refund:${refund.id}:reconcile`,
      payload: { refundRequestId: refund.id },
      runAfter: now,
      maxAttempts: 8,
    });
  }
  const exports = await db
    .select({ id: dataExportRequest.id })
    .from(dataExportRequest)
    .where(inArray(dataExportRequest.status, ["queued", "failed"]))
    .limit(100);
  for (const item of exports) {
    await enqueueOperationalJob({
      type: "export_generation",
      dedupeKey: `export:${item.id}`,
      payload: { exportId: item.id },
      runAfter: now,
    });
  }
  const paymentEvents = await db
    .select({ id: paymentEvent.id })
    .from(paymentEvent)
    .where(inArray(paymentEvent.status, ["received", "failed"]))
    .limit(100);
  for (const event of paymentEvents) {
    await enqueueOperationalJob({
      type: "payment_event_reconciliation",
      dedupeKey: `payment-event:${event.id}:reconcile`,
      payload: { paymentEventId: event.id },
      runAfter: now,
      maxAttempts: 8,
    });
  }
  const outbox = await db
    .select({ id: notificationOutbox.id })
    .from(notificationOutbox)
    .where(inArray(notificationOutbox.status, ["pending", "failed"]))
    .limit(500);
  for (const item of outbox) {
    await enqueueOperationalJob({
      type: "notification_delivery",
      dedupeKey: `notification-outbox:${item.id}:deliver`,
      payload: { outboxId: item.id },
      runAfter: now,
      maxAttempts: 8,
    });
  }
  return {
    feedback: dueFeedback.length,
    refunds: refunds.length,
    exports: exports.length,
    paymentEvents: paymentEvents.length,
    notifications: outbox.length,
  };
}

type ClaimedJob = typeof operationalJob.$inferSelect;

async function claimNextJob(
  workerId: string,
  now: Date,
): Promise<ClaimedJob | null> {
  const lockCutoff = new Date(
    now.getTime() -
      getServerEnv().OPERATIONS_LOCK_TIMEOUT_MINUTES * 60 * 1000,
  );
  const nowIso = now.toISOString();
  const lockCutoffIso = lockCutoff.toISOString();
  return db.transaction(async (tx) => {
    const result = await tx.execute(sql`
      with candidate as (
        select id
          from operational_job
         where (
           status in ('pending', 'failed')
           or (status = 'running' and locked_at < ${lockCutoffIso})
         )
           and run_after <= ${nowIso}
         order by run_after, created_at
         for update skip locked
         limit 1
      )
      update operational_job j
         set status = 'running',
             locked_at = ${nowIso},
             locked_by = ${workerId},
             attempts = j.attempts + 1,
             failure_reason = null,
             updated_at = ${nowIso}
        from candidate
       where j.id = candidate.id
      returning j.*
    `);
    const row = result[0] as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      type: String(row.type),
      status: String(row.status),
      dedupeKey: String(row.dedupe_key),
      payload: (row.payload ?? {}) as Record<string, unknown>,
      runAfter: new Date(String(row.run_after)),
      attempts: Number(row.attempts),
      maxAttempts: Number(row.max_attempts),
      lockedAt: row.locked_at ? new Date(String(row.locked_at)) : null,
      lockedBy: row.locked_by ? String(row.locked_by) : null,
      completedAt: row.completed_at
        ? new Date(String(row.completed_at))
        : null,
      failureReason: row.failure_reason
        ? String(row.failure_reason)
        : null,
      createdAt: new Date(String(row.created_at)),
      updatedAt: new Date(String(row.updated_at)),
    };
  });
}

function requiredPayloadString(
  payload: Record<string, unknown>,
  key: string,
): string {
  const value = payload[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`JOB_PAYLOAD_${key.toUpperCase()}_REQUIRED`);
  }
  return value;
}

async function processJob(job: ClaimedJob, now: Date): Promise<void> {
  switch (job.type as OperationalJobType) {
    case "feedback_reminder":
      await db.transaction((tx) =>
        deliverDueFeedbackReminder(tx, {
          requestId: requiredPayloadString(job.payload, "requestId"),
          now,
        }),
      );
      return;
    case "proposal_expiration":
      await expireDueProposals(now);
      return;
    case "connection_expiration":
      await expireDueConnections(now);
      return;
    case "refund_reconciliation":
      await processRefundRequest({
        refundRequestId: requiredPayloadString(
          job.payload,
          "refundRequestId",
        ),
      });
      return;
    case "payment_event_reconciliation": {
      const paymentEventId = requiredPayloadString(
        job.payload,
        "paymentEventId",
      );
      const event = await db.query.paymentEvent.findFirst({
        where: eq(paymentEvent.id, paymentEventId),
      });
      if (!event || event.status === "processed") return;
      throw new Error("PAYMENT_EVENT_REQUIRES_ADMIN_RECONCILIATION");
    }
    case "notification_delivery": {
      const outboxId = requiredPayloadString(job.payload, "outboxId");
      const item = await db.query.notificationOutbox.findFirst({
        where: eq(notificationOutbox.id, outboxId),
      });
      if (!item || ["processed", "disabled"].includes(item.status)) return;
      await db
        .update(notificationOutbox)
        .set({
          status: "failed",
          attempts: sql`${notificationOutbox.attempts} + 1`,
        })
        .where(eq(notificationOutbox.id, item.id));
      throw new Error("EXTERNAL_NOTIFICATION_ADAPTER_NOT_CONFIGURED");
    }
    case "sanction_expiration":
      await expireDueSanctions(now);
      return;
    case "lifecycle_scan":
      await runDataLifecycle({
        apply: job.payload.apply === true,
        now,
      });
      return;
    case "export_generation":
      await processDataExport(
        requiredPayloadString(job.payload, "exportId"),
        now,
      );
      return;
  }
}

export async function runOperationalJobs(input?: {
  now?: Date;
  workerId?: string;
  maxJobs?: number;
}) {
  const now = input?.now ?? new Date();
  const workerId =
    input?.workerId ?? `${os.hostname()}:${process.pid}:${randomUUID()}`;
  const maxJobs =
    input?.maxJobs ?? getServerEnv().OPERATIONS_MAX_JOBS_PER_RUN;
  const enqueued = await enqueueScheduledOperations(now);
  let succeeded = 0;
  let failed = 0;
  let dead = 0;
  for (let index = 0; index < maxJobs; index += 1) {
    const job = await claimNextJob(workerId, new Date());
    if (!job) break;
    try {
      await processJob(job, now);
      await db.transaction(async (tx) => {
        await tx
          .update(operationalJob)
          .set({
            status: "succeeded",
            completedAt: new Date(),
            lockedAt: null,
            lockedBy: null,
            failureReason: null,
          })
          .where(
            and(
              eq(operationalJob.id, job.id),
              eq(operationalJob.lockedBy, workerId),
            ),
          );
        await tx.insert(auditEvent).values({
          id: randomUUID(),
          actorUserId: null,
          actorKind: "system",
          action: "operational_job.succeeded",
          targetType: "operational_job",
          targetId: job.id,
          metadata: { type: job.type, attempts: job.attempts },
        });
      });
      succeeded += 1;
    } catch (error) {
      const next = afterJobFailure({
        attempts: job.attempts,
        maxAttempts: job.maxAttempts,
      });
      await db.transaction(async (tx) => {
        await tx
          .update(operationalJob)
          .set({
            status: next,
            runAfter: new Date(Date.now() + retryDelayMs(job.attempts)),
            lockedAt: null,
            lockedBy: null,
            failureReason: safeFailureCode(error),
          })
          .where(
            and(
              eq(operationalJob.id, job.id),
              eq(operationalJob.lockedBy, workerId),
            ),
          );
        await tx.insert(auditEvent).values({
          id: randomUUID(),
          actorUserId: null,
          actorKind: "system",
          action:
            next === "dead"
              ? "operational_job.dead_lettered"
              : "operational_job.retry_scheduled",
          targetType: "operational_job",
          targetId: job.id,
          metadata: {
            type: job.type,
            attempts: job.attempts,
            code: safeFailureCode(error),
          },
        });
      });
      if (next === "dead") dead += 1;
      else failed += 1;
    }
  }
  return { workerId, enqueued, succeeded, failed, dead };
}

export async function getOperationalDashboard() {
  const [jobs, summaryResult] = await Promise.all([
    db
      .select()
      .from(operationalJob)
      .orderBy(desc(operationalJob.createdAt))
      .limit(300),
    db.execute(sql`
      select
        current_database() as database_name,
        (select count(*)::int from introduction_proposal
          where status in ('draft', 'ready', 'sent')) as open_proposals,
        (select count(*)::int from introduction_connection
          where status not in ('contact_revealed', 'refunded', 'cancelled')) as open_connections,
        (select count(*)::int from refund_request
          where status in ('requested', 'processing', 'failed')) as refund_attention,
        (select count(*)::int from payment_event
          where status in ('received', 'failed')) as payment_event_attention,
        (select count(*)::int from moderation_case
          where status not in ('resolved', 'closed')) as safety_attention,
        (select count(*)::int from data_export_request
          where status in ('queued', 'processing', 'failed')) as export_attention,
        (select count(*)::int from deletion_request
          where status in ('requested', 'scheduled', 'processing')) as deletion_attention,
        (select count(*)::int from notification_outbox
          where status in ('pending', 'failed')) as notification_attention,
        (select count(*)::int from audit_event) as audit_events
    `),
  ]);
  const summaryRows = [...summaryResult] as unknown as Array<
    Record<string, string | number>
  >;
  const summary = summaryRows[0] ?? {};
  const counts = Object.fromEntries(
    ["pending", "running", "succeeded", "failed", "dead"].map((status) => [
      status,
      jobs.filter((job) => job.status === status).length,
    ]),
  );
  return {
    counts,
    jobs,
    failedJobs: jobs.filter((job) =>
      ["failed", "dead"].includes(job.status),
    ),
    health: {
      database: String(summary.database_name ?? "unknown"),
      connected: Boolean(summary.database_name),
      openProposals: Number(summary.open_proposals ?? 0),
      openConnections: Number(summary.open_connections ?? 0),
      refundAttention: Number(summary.refund_attention ?? 0),
      paymentEventAttention: Number(summary.payment_event_attention ?? 0),
      safetyAttention: Number(summary.safety_attention ?? 0),
      exportAttention: Number(summary.export_attention ?? 0),
      deletionAttention: Number(summary.deletion_attention ?? 0),
      notificationAttention: Number(summary.notification_attention ?? 0),
      auditEvents: Number(summary.audit_events ?? 0),
    },
  };
}

export async function retryOperationalJobAsAdmin(input: {
  actorUserId: string;
  actorRole: string;
  jobId: string;
  reason: string;
}) {
  if (input.actorRole !== "admin") throw new Error("ADMIN_REQUIRED");
  if (input.reason.trim().length < 10) throw new Error("REASON_REQUIRED");
  await db.transaction(async (tx) => {
    const job = await tx.query.operationalJob.findFirst({
      where: eq(operationalJob.id, input.jobId),
    });
    if (!job || !["failed", "dead"].includes(job.status)) {
      throw new Error("JOB_NOT_RETRYABLE");
    }
    await tx
      .update(operationalJob)
      .set({
        status: "pending",
        runAfter: new Date(),
        lockedAt: null,
        lockedBy: null,
        completedAt: null,
        failureReason: null,
      })
      .where(eq(operationalJob.id, job.id));
    await tx.insert(auditEvent).values({
      id: randomUUID(),
      actorUserId: input.actorUserId,
      actorKind: "user",
      action: "operational_job.manual_retry",
      targetType: "operational_job",
      targetId: job.id,
      metadata: { reason: input.reason },
    });
  });
}
