import { randomUUID } from "node:crypto";

import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required.");

const database = new URL(databaseUrl);
if (
  process.env.NODE_ENV !== "production" &&
  !["localhost", "127.0.0.1", "::1"].includes(database.hostname)
) {
  throw new Error(
    "Development expiration refused: use a local PostgreSQL database.",
  );
}

const externalEnabled =
  process.env.PROPOSAL_EXTERNAL_NOTIFICATIONS_ENABLED === "true";
const client = postgres(databaseUrl, { max: 1 });

async function addNotification(tx, input) {
  const notificationId = randomUUID();
  await tx`
    insert into notification (
      id, user_id, proposal_id, type, title, body, dedupe_key
    ) values (
      ${notificationId}, ${input.userId}, ${input.proposalId}, ${input.type},
      ${input.title}, ${input.body}, ${input.dedupeKey}
    ) on conflict (dedupe_key) do nothing
  `;
  await tx`
    insert into notification_outbox (
      id, user_id, proposal_id, event_type, dedupe_key, payload, status
    ) values (
      ${randomUUID()}, ${input.userId}, ${input.proposalId}, ${input.type},
      ${input.dedupeKey}, ${tx.json({ proposalId: input.proposalId })},
      ${externalEnabled ? "pending" : "disabled"}
    ) on conflict (dedupe_key) do nothing
  `;
}

const result = await client.begin(async (tx) => {
  const now = new Date();
  const nearing = await tx`
    select p.id, u.id as user_id
      from introduction_proposal p
      join introduction_participant ip on ip.proposal_id = p.id
      join member_profile mp on mp.id = ip.member_profile_id
      join "user" u on u.id = mp.user_id
     where p.status = 'sent'
       and p.expires_at > ${now}
       and p.expires_at <= ${new Date(now.getTime() + 24 * 60 * 60 * 1000)}
  `;
  for (const row of nearing) {
    await addNotification(tx, {
      userId: row.user_id,
      proposalId: row.id,
      type: "introduction_expiring",
      title: "소개 확인 시간이 얼마 남지 않았어요",
      body: "앱에서 소개 내용을 확인해주세요. 외부 알림에는 상세 내용을 담지 않습니다.",
      dedupeKey: `proposal:${row.id}:expiring:${row.user_id}`,
    });
  }

  const due = await tx`
    select id
      from introduction_proposal
     where status = 'sent' and expires_at <= ${now}
     order by id
     for update skip locked
  `;
  let expired = 0;
  for (const row of due) {
    const changed = await tx`
      update introduction_proposal
         set status = 'expired', closed_at = ${now}, updated_at = ${now}
       where id = ${row.id} and status = 'sent'
       returning id
    `;
    if (changed.length === 0) continue;
    expired += 1;
    await tx`
      update introduction_participant
         set active = false
       where proposal_id = ${row.id}
    `;
    await tx`
      insert into audit_event (
        id, actor_user_id, actor_kind, action, target_type, target_id, metadata
      ) values (
        ${randomUUID()}, null, 'system', 'proposal.expired', 'proposal',
        ${row.id}, ${tx.json({ source: "expiration_command" })}
      )
    `;
    const owners = await tx`
      select u.id as user_id
        from introduction_participant ip
        join member_profile mp on mp.id = ip.member_profile_id
        join "user" u on u.id = mp.user_id
       where ip.proposal_id = ${row.id}
    `;
    for (const owner of owners) {
      await addNotification(tx, {
        userId: owner.user_id,
        proposalId: row.id,
        type: "introduction_closed",
        title: "이번 소개가 종료되었어요",
        body: "더 잘 맞는 분이 발견되면 다시 알려드릴게요.",
        dedupeKey: `proposal:${row.id}:expired:${owner.user_id}`,
      });
    }
  }
  return { expired, nearing: nearing.length };
});

console.log(
  `Proposal maintenance complete: expired=${result.expired}, nearing_notifications=${result.nearing}`,
);
await client.end();
