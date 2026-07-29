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

const provider = process.env.PAYMENT_PROVIDER ?? "fake";
const fakeEnabled = process.env.PAYMENT_FAKE_PROVIDER_ENABLED === "true";
if (
  provider === "fake" &&
  (process.env.NODE_ENV === "production" || !fakeEnabled)
) {
  throw new Error("Fake payment provider is disabled.");
}
if (provider === "toss" && !process.env.TOSS_SECRET_KEY) {
  throw new Error("TOSS_SECRET_KEY is required.");
}

const client = postgres(databaseUrl, { max: 2 });

async function addNotification(tx, input) {
  await tx`
    insert into notification (
      id, user_id, proposal_id, type, title, body, dedupe_key
    ) values (
      ${randomUUID()}, ${input.userId}, ${input.proposalId}, ${input.type},
      ${input.title}, ${input.body}, ${input.dedupeKey}
    ) on conflict (dedupe_key) do nothing
  `;
  await tx`
    insert into notification_outbox (
      id, user_id, proposal_id, event_type, dedupe_key, payload, status
    ) values (
      ${randomUUID()}, ${input.userId}, ${input.proposalId}, ${input.type},
      ${input.dedupeKey}, ${tx.json({ proposalId: input.proposalId })},
      'disabled'
    ) on conflict (dedupe_key) do nothing
  `;
}

const maintenance = await client.begin(async (tx) => {
  const now = new Date();
  const nearing = await tx`
    select id, proposal_id
      from introduction_connection
     where status in ('awaiting_payments', 'partially_paid')
       and payment_deadline > ${now}
       and payment_deadline <= ${new Date(now.getTime() + 12 * 60 * 60 * 1000)}
  `;
  for (const connection of nearing) {
    const participants = await tx`
      select user_id
        from connection_participant
       where connection_id = ${connection.id}
    `;
    for (const participant of participants) {
      await addNotification(tx, {
        userId: participant.user_id,
        proposalId: connection.proposal_id,
        type: "payment_deadline_approaching",
        title: "연결 절차 확인 기한이 다가오고 있어요",
        body: "앱에서 회원님의 연결 상태를 확인해주세요. 상대방의 구체적인 진행 상태는 공개하지 않습니다.",
        dedupeKey: `connection:${connection.id}:deadline-approaching:${participant.user_id}`,
      });
    }
  }
  const due = await tx`
    select id, proposal_id, status
      from introduction_connection
     where status in ('awaiting_payments', 'partially_paid')
       and payment_deadline <= ${now}
     order by id
     for update skip locked
  `;
  let expired = 0;
  const refunds = [];
  for (const connection of due) {
    const obligations = await tx`
      select *
        from payment_obligation
       where connection_id = ${connection.id}
       order by id
       for update
    `;
    const paid = obligations.filter((item) => item.state === "paid");
    if (paid.length >= 2) continue;
    expired += 1;
    const next = paid.length === 1 ? "refund_pending" : "payment_expired";
    await tx`
      update introduction_connection
         set status = ${next},
             closed_at = ${paid.length === 0 ? now : null},
             updated_at = ${now}
       where id = ${connection.id}
         and status in ('awaiting_payments', 'partially_paid')
    `;
    await tx`
      update payment_obligation
         set state = 'cancelled', updated_at = ${now}
       where connection_id = ${connection.id}
         and state in ('pending', 'processing', 'failed')
    `;
    if (paid.length === 1) {
      const obligation = paid[0];
      const refundId = randomUUID();
      const idempotencyKey = `refund_${randomUUID()}`;
      await tx`
        insert into refund_request (
          id, obligation_id, provider, idempotency_key, kind, status,
          reason, amount, currency, requested_by_user_id, actor_kind,
          requested_at, created_at, updated_at
        ) values (
          ${refundId}, ${obligation.id}, ${obligation.provider},
          ${idempotencyKey}, 'automatic_expiry', 'requested',
          '상대방 결제 기한 만료에 따른 소개 연결 결제 전액 자동 환불입니다.',
          ${obligation.amount}, 'KRW', null, 'system', ${now}, ${now}, ${now}
        ) on conflict (obligation_id) do nothing
      `;
      const [refund] = await tx`
        select id
          from refund_request
         where obligation_id = ${obligation.id}
      `;
      await tx`
        update payment_obligation
           set state = 'refund_pending', updated_at = ${now}
         where id = ${obligation.id} and state = 'paid'
      `;
      if (refund) refunds.push(refund.id);
      await addNotification(tx, {
        userId: obligation.user_id,
        proposalId: connection.proposal_id,
        type: "refund_initiated",
        title: "환불 절차가 시작되었어요",
        body: "결제 금액 전액의 환불 처리를 시작했습니다.",
        dedupeKey: `refund:${refund?.id ?? refundId}:initiated:${obligation.user_id}`,
      });
    }
    const participants = await tx`
      select user_id
        from connection_participant
       where connection_id = ${connection.id}
    `;
    for (const participant of participants) {
      await addNotification(tx, {
        userId: participant.user_id,
        proposalId: connection.proposal_id,
        type: "connection_payment_closed",
        title: "이번 연결 절차가 종료되었어요",
        body: "결제 기한 안에 연결 절차가 완료되지 않았습니다. 상대방의 구체적인 진행 상태는 공개하지 않습니다.",
        dedupeKey: `connection:${connection.id}:payment-expired:${participant.user_id}`,
      });
    }
    await tx`
      insert into audit_event (
        id, actor_user_id, actor_kind, action, target_type, target_id, metadata
      ) values (
        ${randomUUID()}, null, 'system', 'connection.payment_expired',
        'connection', ${connection.id},
        ${tx.json({
          source: "expiration_command",
          paidParticipantCount: paid.length,
          toStatus: next,
        })}
      )
    `;
  }
  return { expired, refunds, nearing: nearing.length };
});

let refunded = 0;
let refundFailed = 0;
for (const refundId of maintenance.refunds) {
  const prepared = await client.begin(async (tx) => {
    const [refund] = await tx`
      select r.*, po.connection_id, po.proposal_id, po.user_id,
             po.provider_payment_key
        from refund_request r
        join payment_obligation po on po.id = r.obligation_id
       where r.id = ${refundId}
       for update
    `;
    if (!refund || refund.status === "completed") return null;
    if (!["requested", "failed"].includes(refund.status)) return null;
    const [attempt] = await tx`
      select order_id
        from payment_attempt
       where obligation_id = ${refund.obligation_id}
         and state = 'succeeded'
       order by confirmed_at desc
       limit 1
    `;
    if (!attempt || !refund.provider_payment_key) {
      await tx`
        update refund_request
           set status = 'failed', failure_code = 'REFUND_PAYMENT_NOT_FOUND',
               failed_at = now(), updated_at = now()
         where id = ${refund.id}
      `;
      return null;
    }
    await tx`
      update refund_request
         set status = 'processing', processing_at = now(),
             failure_code = null, updated_at = now()
       where id = ${refund.id}
    `;
    return { refund, attempt };
  });
  if (!prepared) continue;

  try {
    let transactionKey;
    let cancelledAt;
    if (prepared.refund.provider === "fake") {
      if (process.env.NODE_ENV === "production" || !fakeEnabled) {
        throw new Error("FAKE_REFUND_DISABLED");
      }
      transactionKey = `fake_refund_${prepared.refund.idempotency_key}`;
      cancelledAt = new Date().toISOString();
    } else {
      const authorization = Buffer.from(
        `${process.env.TOSS_SECRET_KEY}:`,
      ).toString("base64");
      const response = await fetch(
        `https://api.tosspayments.com/v1/payments/${encodeURIComponent(
          prepared.refund.provider_payment_key,
        )}/cancel`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${authorization}`,
            "Content-Type": "application/json",
            "Idempotency-Key": prepared.refund.idempotency_key,
          },
          body: JSON.stringify({ cancelReason: prepared.refund.reason }),
        },
      );
      const payload = await response.json();
      const cancel = Array.isArray(payload.cancels)
        ? payload.cancels.at(-1)
        : null;
      if (
        !response.ok ||
        payload.status !== "CANCELED" ||
        payload.orderId !== prepared.attempt.order_id ||
        payload.paymentKey !== prepared.refund.provider_payment_key ||
        cancel?.cancelStatus !== "DONE" ||
        cancel?.cancelAmount !== prepared.refund.amount
      ) {
        throw new Error("TOSS_REFUND_NOT_CONFIRMED");
      }
      transactionKey = cancel.transactionKey;
      cancelledAt = cancel.canceledAt;
    }

    await client.begin(async (tx) => {
      const completedAt = new Date(cancelledAt);
      await tx`
        update refund_request
           set status = 'completed', completed_at = ${completedAt},
               provider_transaction_key = ${transactionKey},
               failure_code = null, updated_at = ${completedAt}
         where id = ${prepared.refund.id}
           and status = 'processing'
      `;
      await tx`
        update payment_obligation
           set state = 'refunded', refunded_at = ${completedAt},
               provider_status = 'CANCELED', updated_at = ${completedAt}
         where id = ${prepared.refund.obligation_id}
           and state = 'refund_pending'
      `;
      const [remaining] = await tx`
        select count(*)::int as count
          from payment_obligation
         where connection_id = ${prepared.refund.connection_id}
           and state in ('paid', 'refund_pending')
      `;
      if (remaining.count === 0) {
        await tx`
          update introduction_connection
             set status = 'refunded', closed_at = ${completedAt},
                 updated_at = ${completedAt}
           where id = ${prepared.refund.connection_id}
             and status = 'refund_pending'
        `;
      }
      await addNotification(tx, {
        userId: prepared.refund.user_id,
        proposalId: prepared.refund.proposal_id,
        type: "refund_completed",
        title: "환불이 완료되었어요",
        body: "결제 금액 전액의 환불이 완료되었습니다.",
        dedupeKey: `refund:${prepared.refund.id}:completed:${prepared.refund.user_id}`,
      });
      await tx`
        insert into audit_event (
          id, actor_user_id, actor_kind, action, target_type, target_id, metadata
        ) values (
          ${randomUUID()}, null, 'system', 'refund.completed', 'refund',
          ${prepared.refund.id},
          ${tx.json({ source: "expiration_command" })}
        )
      `;
    });
    refunded += 1;
  } catch {
    refundFailed += 1;
    await client.begin(async (tx) => {
      await tx`
        update refund_request
           set status = 'failed', failed_at = now(),
               failure_code = 'REFUND_PROVIDER_ERROR', updated_at = now()
         where id = ${prepared.refund.id}
           and status = 'processing'
      `;
      await addNotification(tx, {
        userId: prepared.refund.user_id,
        proposalId: prepared.refund.proposal_id,
        type: "refund_support_required",
        title: "환불 확인에 시간이 더 필요해요",
        body: "지원팀이 환불 상태를 확인하고 있습니다. 결제 정보는 안전하게 보존됩니다.",
        dedupeKey: `refund:${prepared.refund.id}:failed:${prepared.refund.user_id}`,
      });
    });
  }
}

console.log(
  `Connection maintenance complete: expired=${maintenance.expired}, nearing_notifications=${maintenance.nearing}, refund_requested=${maintenance.refunds.length}, refunded=${refunded}, refund_failed=${refundFailed}`,
);
await client.end();
