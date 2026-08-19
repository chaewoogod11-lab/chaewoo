import { describe, expect, it } from "vitest";

const runDatabaseTests = process.env.RUN_DATABASE_TESTS === "true";

describe.skipIf(!runDatabaseTests)(
  "Phase 4 real PostgreSQL concurrency and privacy",
  () => {
    it("keeps duplicate confirmations and contact access consistent", async () => {
      const { and, eq, sql } = await import("drizzle-orm");
      const { db } = await import("@/db/client");
      const {
        contactAccessLedger,
        introductionConnection,
        paymentAttempt,
        paymentEvent,
        paymentObligation,
        user,
      } = await import("@/db/schema");
      const {
        completeOwnFakePayment,
        getOwnConnectionByProposal,
        getOwnContact,
        initiateOwnPayment,
      } = await import("./repository");

      const proposalId = "77777777-7777-4777-8777-777777777777";
      const [memberI, memberJ, memberA] = await Promise.all(
        [
          "member-i@example.invalid",
          "member-j@example.invalid",
          "member-a@example.invalid",
        ].map((email) =>
          db.query.user.findFirst({
            where: eq(user.email, email),
          }),
        ),
      );
      if (!memberI || !memberJ || !memberA) {
        throw new Error("PHASE4_DATABASE_TEST_SEED_REQUIRED");
      }

      // The development seed intentionally uses a fixed historical clock so its
      // scenarios remain deterministic. Refresh only this isolated test
      // obligation deadline so the concurrency test does not expire as the real
      // calendar advances.
      const testPaymentDeadline = new Date(Date.now() + 60 * 60 * 1000);
      await db.transaction(async (tx) => {
        await tx
          .update(introductionConnection)
          .set({ paymentDeadline: testPaymentDeadline })
          .where(eq(introductionConnection.proposalId, proposalId));
        await tx
          .update(paymentObligation)
          .set({ paymentDeadline: testPaymentDeadline })
          .where(eq(paymentObligation.proposalId, proposalId));
      });

      const ownView = await getOwnConnectionByProposal(memberI.id, proposalId);
      expect(ownView).not.toBeNull();
      const serialized = JSON.stringify(ownView);
      expect(serialized).not.toContain("providerPaymentKey");
      expect(serialized).not.toContain("otherPayment");
      expect(serialized).not.toContain("otherConsent");
      await expect(
        initiateOwnPayment({
          actorUserId: memberA.id,
          proposalId,
        }),
      ).rejects.toThrow();

      const attemptI = await initiateOwnPayment({
        actorUserId: memberI.id,
        proposalId,
      });
      await Promise.all([
        completeOwnFakePayment({
          actorUserId: memberI.id,
          proposalId,
          attemptId: attemptI.attemptId,
          scenario: "duplicate_webhook",
        }),
        completeOwnFakePayment({
          actorUserId: memberI.id,
          proposalId,
          attemptId: attemptI.attemptId,
          scenario: "duplicate_webhook",
        }),
      ]);
      await expect(
        getOwnContact({
          actorUserId: memberI.id,
          proposalId,
          requestMetadata: { test: "before-both-paid" },
        }),
      ).rejects.toThrow("CONTACT_NOT_AVAILABLE");

      const attemptJ = await initiateOwnPayment({
        actorUserId: memberJ.id,
        proposalId,
      });
      await Promise.all([
        completeOwnFakePayment({
          actorUserId: memberJ.id,
          proposalId,
          attemptId: attemptJ.attemptId,
          scenario: "success",
        }),
        completeOwnFakePayment({
          actorUserId: memberJ.id,
          proposalId,
          attemptId: attemptJ.attemptId,
          scenario: "success",
        }),
      ]);

      const [first, second] = await Promise.all([
        getOwnContact({
          actorUserId: memberI.id,
          proposalId,
          requestMetadata: { test: "concurrent-a" },
        }),
        getOwnContact({
          actorUserId: memberI.id,
          proposalId,
          requestMetadata: { test: "concurrent-b" },
        }),
      ]);
      expect([first.accessKind, second.accessKind].sort()).toEqual([
        "first_reveal",
        "repeat_access",
      ]);

      const [paidCount, succeededAttempts, fakeEvents, firstReveals] =
        await Promise.all([
          db
            .select({ count: sql<number>`count(*)::int` })
            .from(paymentObligation)
            .where(
              and(
                eq(paymentObligation.proposalId, proposalId),
                eq(paymentObligation.state, "paid"),
              ),
            ),
          db
            .select({ count: sql<number>`count(*)::int` })
            .from(paymentAttempt)
            .innerJoin(
              paymentObligation,
              eq(paymentObligation.id, paymentAttempt.obligationId),
            )
            .where(
              and(
                eq(paymentObligation.proposalId, proposalId),
                eq(paymentAttempt.state, "succeeded"),
              ),
            ),
          db
            .select({ count: sql<number>`count(*)::int` })
            .from(paymentEvent)
            .where(eq(paymentEvent.provider, "fake")),
          db
            .select({ count: sql<number>`count(*)::int` })
            .from(contactAccessLedger)
            .where(
              and(
                eq(contactAccessLedger.proposalId, proposalId),
                eq(contactAccessLedger.viewerUserId, memberI.id),
                eq(contactAccessLedger.accessKind, "first_reveal"),
              ),
            ),
        ]);
      expect(paidCount[0]?.count).toBe(2);
      expect(succeededAttempts[0]?.count).toBe(2);
      expect(fakeEvents[0]?.count).toBe(1);
      expect(firstReveals[0]?.count).toBe(1);
    });
  },
);
