import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import { confirmOwnPayment } from "@/features/connection/repository";

export const metadata: Metadata = { title: "결제 확인" };

function queryValue(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

export default async function PaymentSuccessPage({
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
  const parsed = z
    .object({
      paymentKey: z.string().min(1).max(200),
      orderId: z.string().min(6).max(64),
      amount: z.coerce.number().int().positive(),
    })
    .safeParse({
      paymentKey: queryValue(query.paymentKey),
      orderId: queryValue(query.orderId),
      amount: queryValue(query.amount),
    });
  let confirmed = false;
  if (parsed.success) {
    try {
      await confirmOwnPayment({
        actorUserId: session.user.id,
        proposalId,
        ...parsed.data,
      });
      confirmed = true;
    } catch {
      confirmed = false;
    }
  }

  return (
    <section className="result-shell">
      <article className="result-card">
        <p className="eyebrow">결제 확인</p>
        <h1>
          {confirmed
            ? "회원님의 결제가 확인되었습니다."
            : "결제 결과를 확인하지 못했습니다."}
        </h1>
        <p>
          {confirmed
            ? "연결 절차가 아직 완료되지 않았습니다. 두 분의 결제가 모두 확인되면 연락처가 공개됩니다."
            : "브라우저 이동만으로 결제를 완료 처리하지 않았습니다. 결제 상태를 다시 확인하거나 지원팀에 문의해주세요."}
        </p>
        <Link
          className="button button-primary"
          href={`/introductions/${proposalId}/connection`}
        >
          연결 상태 확인
        </Link>
      </article>
    </section>
  );
}
