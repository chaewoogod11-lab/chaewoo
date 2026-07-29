import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

const runDatabaseTests = process.env.RUN_PHASE5_DATABASE_TESTS === "true";

describe.skipIf(!runDatabaseTests)(
  "Phase 5 real PostgreSQL privacy and operations",
  () => {
    it("enforces private feedback, safety, support, export, and lifecycle boundaries", async () => {
      const { and, eq, sql } = await import("drizzle-orm");
      const { db } = await import("@/db/client");
      const {
        dataExportRequest,
        deletionRequest,
        memberProfile,
        memberReport,
        operationalJob,
        supportMessage,
        user,
      } = await import("@/db/schema");
      const {
        getOwnFeedbackRequest,
        listFeedbackForStaff,
        submitOwnFeedback,
      } = await import("@/features/feedback/repository");
      const {
        getOwnReadyExport,
        processDataExport,
        requestOwnDataExport,
        requestOwnDeletion,
        runDataLifecycle,
      } = await import("@/features/lifecycle/repository");
      const {
        enqueueOperationalJob,
        runOperationalJobs,
      } = await import("@/features/operations/repository");
      const { createPrivatePhotoStorage } = await import(
        "@/features/profile/storage"
      );
      const {
        getEvidenceForAuthorizedViewer,
        getOwnReport,
      } = await import("@/features/safety/repository");
      const {
        addStaffSupportMessage,
        getOwnSupportRequest,
      } = await import("@/features/support/repository");

      const [memberA, memberC, memberI, memberJ, operator] = await Promise.all(
        [
          "member-a@example.invalid",
          "member-c@example.invalid",
          "member-i@example.invalid",
          "member-j@example.invalid",
          "operator@example.invalid",
        ].map((email) =>
          db.query.user.findFirst({ where: eq(user.email, email) }),
        ),
      );
      if (!memberA || !memberC || !memberI || !memberJ || !operator) {
        throw new Error("PHASE5_DATABASE_TEST_SEED_REQUIRED");
      }

      const feedbackRequestId =
        "ffffffff-ffff-4fff-8fff-fffffffffff1";
      const feedback = await getOwnFeedbackRequest(
        memberI.id,
        feedbackRequestId,
      );
      if (!feedback) throw new Error("PHASE5_FEEDBACK_SEED_REQUIRED");
      expect(feedback?.request.checkpoint).toBe("initial_conversation");
      expect(
        await getOwnFeedbackRequest(memberJ.id, feedbackRequestId),
      ).toBeNull();
      const revision = await submitOwnFeedback({
        actorUserId: memberI.id,
        requestId: feedbackRequestId,
        answers: {
          checkpoint: "initial_conversation",
          conversationStatus: "conversation_natural",
          profileMatchRating: 5,
          nextIntroductionImprovement: "대화 소재를 조금 더 알려주세요.",
        },
      });
      expect(revision.revisionNumber).toBeGreaterThan(1);
      const staffFeedback = await listFeedbackForStaff({
        actorRole: "operator",
        proposalId: feedback.request.proposalId,
      });
      expect(JSON.stringify(staffFeedback)).not.toContain("currentlyUnsafe");
      expect(JSON.stringify(staffFeedback)).not.toContain("report");

      const reportId = "55555555-5555-4555-8555-555555555201";
      const ownReport = await getOwnReport({
        actorUserId: memberI.id,
        reportId,
      });
      expect(ownReport?.report.category).toBe(
        "profile_or_photo_mismatch",
      );
      expect(
        await getOwnReport({ actorUserId: memberJ.id, reportId }),
      ).toBeNull();
      const evidenceId = ownReport?.evidence[0]?.id;
      expect(evidenceId).toBeTruthy();
      await expect(
        getEvidenceForAuthorizedViewer({
          actorUserId: memberJ.id,
          actorRole: "member",
          evidenceId: evidenceId!,
          requestMetadata: { test: true },
        }),
      ).rejects.toThrow("EVIDENCE_NOT_FOUND");

      await expect(
        db
          .update(memberReport)
          .set({ description: "변조 시도는 실패해야 합니다. 충분히 긴 설명입니다." })
          .where(eq(memberReport.id, reportId)),
      ).rejects.toThrow();

      const supportId = "55555555-5555-4555-8555-555555555251";
      const noteText = "회원에게 노출되면 안 되는 내부 운영 메모입니다.";
      await addStaffSupportMessage({
        actorUserId: operator.id,
        actorRole: "operator",
        requestId: supportId,
        message: noteText,
        internal: true,
        nextStatus: "waiting_for_member",
      });
      const ownSupport = await getOwnSupportRequest(memberA.id, supportId);
      expect(JSON.stringify(ownSupport)).not.toContain(noteText);
      const storedInternal = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(supportMessage)
        .where(
          and(
            eq(supportMessage.requestId, supportId),
            eq(supportMessage.kind, "internal_note"),
          ),
        );
      expect(storedInternal[0]?.count).toBeGreaterThan(0);

      const exportRequest = await requestOwnDataExport({
        actorUserId: memberA.id,
      });
      await processDataExport(exportRequest.id);
      const ready = await getOwnReadyExport({
        actorUserId: memberA.id,
        exportId: exportRequest.id,
      });
      expect(ready?.status).toBe("ready");
      const stored = await createPrivatePhotoStorage().get(
        ready!.storageKey!,
      );
      const exportText = Buffer.from(stored!.bytes).toString("utf8");
      expect(exportText).not.toContain("password");
      expect(exportText).not.toContain("internal_note");
      expect(exportText).not.toContain(noteText);
      expect(exportText).not.toContain("providerPaymentKey");

      const deletion = await requestOwnDeletion({
        actorUserId: memberC.id,
        reason: "데이터베이스 테스트용 삭제 요청입니다.",
      });
      expect(deletion.status).toBe("scheduled");
      const profile = await db.query.memberProfile.findFirst({
        where: eq(memberProfile.userId, memberC.id),
      });
      expect(profile?.status).toBe("paused");
      const storedDeletion = await db.query.deletionRequest.findFirst({
        where: eq(deletionRequest.userId, memberC.id),
      });
      expect(storedDeletion?.status).toBe("scheduled");
      const dryRun = await runDataLifecycle({
        apply: false,
        now: new Date("2030-01-01T00:00:00.000Z"),
      });
      expect(dryRun.mode).toBe("dry-run");
      const stillPresent = await db.query.user.findFirst({
        where: eq(user.id, memberC.id),
      });
      expect(stillPresent?.accountStatus).toBe("active");

      const jobDedupe = `phase5-test:${randomUUID()}`;
      await enqueueOperationalJob({
        type: "sanction_expiration",
        dedupeKey: jobDedupe,
        runAfter: new Date("2020-01-01T00:00:00.000Z"),
      });
      await Promise.all([
        runOperationalJobs({ maxJobs: 20, workerId: `test-a-${randomUUID()}` }),
        runOperationalJobs({ maxJobs: 20, workerId: `test-b-${randomUUID()}` }),
      ]);
      const jobs = await db
        .select()
        .from(operationalJob)
        .where(eq(operationalJob.dedupeKey, jobDedupe));
      expect(jobs).toHaveLength(1);
      expect(jobs[0]?.status).toBe("succeeded");

      const exportRows = await db
        .select()
        .from(dataExportRequest)
        .where(eq(dataExportRequest.id, exportRequest.id));
      expect(exportRows).toHaveLength(1);
    });
  },
);
