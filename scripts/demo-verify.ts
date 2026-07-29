import { inArray, sql } from "drizzle-orm";

import { db } from "../src/db/client";
import {
  introductionConnection,
  introductionProposal,
  memberProfile,
  memberReport,
  operationalJob,
  user,
} from "../src/db/schema";
import { DEMO_ACCOUNTS } from "../src/features/demo/accounts";
import { getDemoAccess } from "../src/features/demo/runtime";

async function main() {
const access = getDemoAccess();
if (!access.allowed) {
  throw new Error(`DEMO_VERIFY_REFUSED:${access.reason}`);
}

const expectedEmails = DEMO_ACCOUNTS.map((account) => account.email);
const [accounts, profileStates, proposalStates, connectionStates, reports, jobs] =
  await Promise.all([
    db
      .select({ email: user.email, role: user.role })
      .from(user)
      .where(inArray(user.email, expectedEmails)),
    db
      .select({ status: memberProfile.status, count: sql<number>`count(*)::int` })
      .from(memberProfile)
      .groupBy(memberProfile.status),
    db
      .select({
        status: introductionProposal.status,
        count: sql<number>`count(*)::int`,
      })
      .from(introductionProposal)
      .groupBy(introductionProposal.status),
    db
      .select({
        status: introductionConnection.status,
        count: sql<number>`count(*)::int`,
      })
      .from(introductionConnection)
      .groupBy(introductionConnection.status),
    db.select({ count: sql<number>`count(*)::int` }).from(memberReport),
    db.select({ count: sql<number>`count(*)::int` }).from(operationalJob),
  ]);

const accountEmails = new Set(accounts.map((account) => account.email));
const missingAccounts = expectedEmails.filter((email) => !accountEmails.has(email));
const profileStatusSet = new Set(profileStates.map((item) => item.status));
const proposalStatusSet = new Set(proposalStates.map((item) => item.status));
const connectionStatusSet = new Set(connectionStates.map((item) => item.status));

const failures = [
  ...(missingAccounts.length > 0
    ? [`missing accounts: ${missingAccounts.join(", ")}`]
    : []),
  ...(["draft", "submitted", "changes_requested", "under_review", "approved", "paused"]
    .filter((status) => !profileStatusSet.has(status))
    .map((status) => `missing profile state: ${status}`)),
  ...(["draft", "sent", "declined", "expired", "mutually_accepted"]
    .filter((status) => !proposalStatusSet.has(status))
    .map((status) => `missing proposal state: ${status}`)),
  ...([
    "awaiting_contact_consent",
    "awaiting_payments",
    "partially_paid",
    "fully_paid",
    "contact_revealed",
    "payment_expired",
    "refund_pending",
    "refunded",
  ]
    .filter((status) => !connectionStatusSet.has(status))
    .map((status) => `missing connection state: ${status}`)),
  ...((reports[0]?.count ?? 0) < 2 ? ["insufficient safety reports"] : []),
  ...((jobs[0]?.count ?? 0) < 1 ? ["missing operational jobs"] : []),
];

if (failures.length > 0) {
  throw new Error(`DEMO_VERIFICATION_FAILED\n- ${failures.join("\n- ")}`);
}

console.log(`Demo verification passed for ${access.databaseName}.`);
console.log(
  `Accounts: ${accounts.length}; reports: ${reports[0]?.count ?? 0}; jobs: ${jobs[0]?.count ?? 0}`,
);
console.log(
  `Profile states: ${profileStates.map((item) => `${item.status}=${item.count}`).join(", ")}`,
);
console.log(
  `Proposal states: ${proposalStates.map((item) => `${item.status}=${item.count}`).join(", ")}`,
);
console.log(
  `Connection states: ${connectionStates.map((item) => `${item.status}=${item.count}`).join(", ")}`,
);
}

void main();
