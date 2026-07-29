import "server-only";

import { randomUUID } from "node:crypto";

import { desc, inArray, sql } from "drizzle-orm";

import { getServerEnv } from "@/config/env";
import { getProductConfig } from "@/config/product";
import { db } from "@/db/client";
import {
  analyticsEvent,
  demoOtpDelivery,
  founderReviewItem,
  introductionConnection,
  introductionProposal,
  memberProfile,
  operationalJob,
  user,
} from "@/db/schema";

import { DEMO_ACCOUNTS } from "./accounts";
import { getDemoAccess } from "./runtime";

export async function recordDemoOtpDelivery(input: {
  phoneNumber: string;
  code: string;
  purpose: "phone-verification" | "password-reset";
}): Promise<void> {
  const access = getDemoAccess();
  if (!access.allowed) throw new Error("DEMO_OTP_DISABLED");
  await db.insert(demoOtpDelivery).values({
    id: randomUUID(),
    phoneLastFour: input.phoneNumber.slice(-4),
    code: input.code,
    purpose: input.purpose,
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
  });
}

export async function getFounderDemoStatus() {
  const env = getServerEnv();
  const config = getProductConfig();
  const accountEmails = DEMO_ACCOUNTS.map((account) => account.email);
  const [
    health,
    accounts,
    profileCount,
    proposalCount,
    connectionCount,
    jobCount,
    reviewCount,
    eventCount,
    latestOtps,
  ] = await Promise.all([
    db.execute(sql`select current_database() as database, true as healthy`),
    db
      .select({
        email: user.email,
        role: user.role,
        phoneVerified: user.phoneNumberVerified,
      })
      .from(user)
      .where(inArray(user.email, accountEmails)),
    db.select({ count: sql<number>`count(*)::int` }).from(memberProfile),
    db.select({ count: sql<number>`count(*)::int` }).from(introductionProposal),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(introductionConnection),
    db.select({ count: sql<number>`count(*)::int` }).from(operationalJob),
    db.select({ count: sql<number>`count(*)::int` }).from(founderReviewItem),
    db.select({ count: sql<number>`count(*)::int` }).from(analyticsEvent),
    db
      .select({
        id: demoOtpDelivery.id,
        phoneLastFour: demoOtpDelivery.phoneLastFour,
        code: demoOtpDelivery.code,
        purpose: demoOtpDelivery.purpose,
        expiresAt: demoOtpDelivery.expiresAt,
      })
      .from(demoOtpDelivery)
      .orderBy(desc(demoOtpDelivery.createdAt))
      .limit(5),
  ]);
  const healthRows = [...health] as unknown as Array<{
    database: string;
    healthy: boolean;
  }>;
  return {
    environment: config.environment,
    database: healthRows[0]?.database ?? "unknown",
    databaseHealthy: healthRows[0]?.healthy === true,
    demoEnabled: config.features.founderDemo,
    paymentProvider: env.PAYMENT_PROVIDER,
    fakePaymentEnabled: env.PAYMENT_FAKE_PROVIDER_ENABLED,
    privateStorageDriver: process.env.PROFILE_STORAGE_DRIVER ?? "unset",
    seededAccountCount: accounts.length,
    expectedAccountCount: DEMO_ACCOUNTS.length,
    counts: {
      profiles: profileCount[0]?.count ?? 0,
      proposals: proposalCount[0]?.count ?? 0,
      connections: connectionCount[0]?.count ?? 0,
      jobs: jobCount[0]?.count ?? 0,
      founderReviews: reviewCount[0]?.count ?? 0,
      analyticsEvents: eventCount[0]?.count ?? 0,
    },
    latestOtps,
  };
}
