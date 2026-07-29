import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import { getPaymentForStaff } from "@/features/connection/repository";

export const metadata: Metadata = { title: "결제 상세" };

export default async function AdminPaymentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(["operator", "admin"]);
  const obligationId = z.string().uuid().safeParse((await params).id).data;
  if (!obligationId) notFound();
  const detail = await getPaymentForStaff({
    actorRole: session.user.role,
    obligationId,
  });
  if (!detail) notFound();

  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">결제 상세</p>
          <h1>{detail.obligation.state}</h1>
        </div>
        <Link href={`/admin/connections/${detail.obligation.connectionId}`}>
          연결 상세
        </Link>
      </header>
      <section className="admin-panel account-facts">
        <h2>불변 결제 의무</h2>
        <dl>
          <div>
            <dt>금액</dt>
            <dd>
              {detail.obligation.amount.toLocaleString("ko-KR")}{" "}
              {detail.obligation.currency}
            </dd>
          </div>
          <div>
            <dt>상품 설명</dt>
            <dd>{detail.obligation.productDescription}</dd>
          </div>
          <div>
            <dt>결제 기한</dt>
            <dd>
              {detail.obligation.paymentDeadline.toLocaleString("ko-KR")}
            </dd>
          </div>
          <div>
            <dt>제공자</dt>
            <dd>{detail.obligation.provider}</dd>
          </div>
        </dl>
      </section>
      <section className="admin-panel">
        <h2>결제 시도</h2>
        {detail.obligation.attempts.map((attempt) => (
          <article className="payment-attempt-row" key={attempt.id}>
            <strong>{attempt.state}</strong>
            <span>주문 {attempt.orderId}</span>
            <time>{attempt.initiatedAt.toLocaleString("ko-KR")}</time>
          </article>
        ))}
      </section>
      <section className="admin-panel">
        <h2>환불 기록</h2>
        {detail.obligation.refunds.length === 0 ? (
          <p className="empty-state">환불 기록이 없습니다.</p>
        ) : (
          detail.obligation.refunds.map((refund) => (
            <article className="payment-attempt-row" key={refund.id}>
              <strong>{refund.status}</strong>
              <span>{refund.kind}</span>
              <time>{refund.requestedAt.toLocaleString("ko-KR")}</time>
            </article>
          ))
        )}
      </section>
    </>
  );
}
