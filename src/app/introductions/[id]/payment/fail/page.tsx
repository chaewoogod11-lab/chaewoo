import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import { markOwnPaymentFailure } from "@/features/connection/repository";

export const metadata: Metadata = { title: "결제 미완료" };

function queryValue(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

export default async function PaymentFailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireRole(["member"]);
  const proposalId = z.string().uuid().safeParse((await params).id).data;
  if (!proposalId) notFound();
  const query = await searchParams;
  const orderId = queryValue(query.orderId);
  if (orderId) {
    await markOwnPaymentFailure({
      actorUserId: session.user.id,
      proposalId,
      orderId,
      code: queryValue(query.code) || "PAYMENT_FAILED",
    });
  }

  return (
    <section className="result-shell">
      <article className="result-card">
        <p className="eyebrow">결제 미완료</p>
        <h1>결제가 완료되지 않았습니다.</h1>
        <p>
          연락처는 공개되지 않았습니다. 결제 기한 안에는 정책이 허용하는
          범위에서 다시 시도할 수 있습니다.
        </p>
        <Link
          className="button button-primary"
          href={`/introductions/${proposalId}/payment`}
        >
          결제 화면으로 돌아가기
        </Link>
      </article>
    </section>
  );
}
