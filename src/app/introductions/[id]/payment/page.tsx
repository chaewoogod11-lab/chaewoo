import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { getProductConfig } from "@/config/product";
import { PaymentLauncher } from "@/components/connection/payment-launcher";
import { requireRole } from "@/features/auth/guard";
import { getConnectionConfig } from "@/features/connection/config";
import { getOwnConnectionByProposal } from "@/features/connection/repository";

export const metadata: Metadata = { title: "소개 연결 결제" };

function krw(amount: number): string {
  return new Intl.NumberFormat("ko-KR", {
    style: "currency",
    currency: "KRW",
    maximumFractionDigits: 0,
  }).format(amount);
}

export default async function IntroductionPaymentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(["member"]);
  const proposalId = z.string().uuid().safeParse((await params).id).data;
  if (!proposalId) notFound();
  const connection = await getOwnConnectionByProposal(
    session.user.id,
    proposalId,
  );
  if (
    !connection ||
    !connection.ownPayment ||
    !["payment_available", "payment_waiting"].includes(connection.stage)
  ) {
    notFound();
  }
  const config = getConnectionConfig();
  const product = getProductConfig();

  return (
    <section className="result-shell">
      <article className="result-card">
        <p className="eyebrow">소개 연결 결제</p>
        <h1>회원님의 결제를 확인해주세요.</h1>
        <dl className="connection-facts">
          <div>
            <dt>소개 연결 이용료</dt>
            <dd>{krw(connection.ownPayment.amount)}</dd>
          </div>
          <div>
            <dt>결제 기한</dt>
            <dd>{connection.ownPayment.deadline.toLocaleString("ko-KR")}</dd>
          </div>
          <div>
            <dt>회원님의 상태</dt>
            <dd>
              {connection.ownPayment.state === "paid"
                ? "결제 확인 완료"
                : "결제 가능"}
            </dd>
          </div>
        </dl>
        <div className="privacy-explanation">
          <strong>상대방의 결제 정보는 공개하지 않습니다</strong>
          <p>
            회원님의 결제가 완료되어도 “연결 절차가 아직 완료되지
            않았습니다”라는 중립적인 상태만 안내합니다. 두 분의 결제가
            모두 확인되기 전에는 연락처가 공개되지 않습니다.
          </p>
        </div>
        {connection.stage === "payment_available" &&
        connection.ownPayment.canPay ? (
          config.provider === "fake" && !product.features.founderDemo ? (
            <p className="form-message" role="status">
              결제 기능은 현재 준비 중입니다. 개발용 가상 결제는 명시적인
              창업자 데모 모드에서만 사용할 수 있습니다.
            </p>
          ) : (
            <PaymentLauncher
              fakeProvider={config.provider === "fake"}
              proposalId={proposalId}
            />
          )
        ) : (
          <p className="form-message form-message-success">
            회원님의 결제가 완료되었습니다. 연결 절차가 아직 완료되지
            않았습니다.
          </p>
        )}
        <section className="legal-draft-notice">
          <h2>결제·환불 정책 초안</h2>
          <ul>
            <li>각 참가자는 소개 연결 이용료를 별도로 결제합니다.</li>
            <li>
              기한 안에 양쪽 결제가 완료되지 않으면 연결이 종료되고,
              한쪽만 결제한 금액은 전액 자동 환불 절차를 시작합니다.
            </li>
            <li>
              양쪽 결제와 연락처 공개 이후에는 법령상 의무 또는 승인된
              예외 정책을 제외하고 환불하지 않습니다.
            </li>
          </ul>
          <p>
            이 문구는 실제 결제 수취 전 한국 법률 검토가 필요한
            임시안입니다.
          </p>
        </section>
        <Link
          className="button button-secondary"
          href={`/introductions/${proposalId}/connection`}
        >
          연결 상태로 돌아가기
        </Link>
      </article>
    </section>
  );
}
