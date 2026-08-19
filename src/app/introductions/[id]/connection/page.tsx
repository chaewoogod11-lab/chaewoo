import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import { withdrawContactConsentAction } from "@/features/connection/actions";
import { getOwnConnectionByProposal } from "@/features/connection/repository";

export const metadata: Metadata = { title: "소개 연결" };

function stageCopy(stage: string) {
  if (stage === "consent_required") {
    return {
      title: "연락처 공유 동의를 확인해주세요",
      body: "두 분 모두 동의한 뒤 각자 결제를 진행할 수 있습니다.",
    };
  }
  if (stage === "consent_waiting") {
    return {
      title: "회원님의 연락처 공유 동의를 받았어요",
      body: "연결 절차가 아직 완료되지 않았습니다. 상대방의 구체적인 진행 상태는 공개하지 않습니다.",
    };
  }
  if (stage === "payment_available") {
    return {
      title: "회원님의 결제를 진행할 수 있어요",
      body: "두 분의 결제가 모두 확인된 뒤에만 연락처가 공개됩니다.",
    };
  }
  if (stage === "payment_waiting") {
    return {
      title: "회원님의 결제가 완료되었습니다",
      body: "연결 절차가 아직 완료되지 않았습니다. 두 분의 결제가 모두 확인되면 연락처가 공개됩니다.",
    };
  }
  if (stage === "contact_available") {
    return {
      title: "두 분의 연결 준비가 완료되었어요",
      body: "서로 동의한 인증 휴대전화 번호를 안전하게 확인할 수 있습니다.",
    };
  }
  if (stage === "refund_processing") {
    return {
      title: "환불 절차를 진행하고 있어요",
      body: "연락처는 공개되지 않습니다. 환불 상태는 회원님의 결제 건에 대해서만 안내합니다.",
    };
  }
  if (stage === "refunded") {
    return {
      title: "환불이 완료되었어요",
      body: "이번 연결은 종료되었고 연락처는 공개되지 않습니다.",
    };
  }
  return {
    title: "이번 연결 절차가 종료되었어요",
    body: "상대방의 구체적인 동의나 결제 상태는 공개하지 않습니다.",
  };
}

export default async function IntroductionConnectionPage({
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
  if (!connection) notFound();
  const copy = stageCopy(connection.stage);

  return (
    <section className="result-shell">
      <article className="result-card">
        <p className="eyebrow">소개 연결</p>
        <h1>두 분 모두 소개를 원하셨어요.</h1>
        <p>
          {connection.otherDisplayName}님과 연락처를 연결하려면 두 분의
          명시적인 동의와 각자의 결제가 필요합니다.
        </p>
        <section className="connection-status-card">
          <span>현재 안내</span>
          <h2>{copy.title}</h2>
          <p>{copy.body}</p>
        </section>
        <div className="privacy-explanation">
          <strong>공개되는 정보</strong>
          <p>
            양쪽 결제가 확인된 뒤 상대방이 이 소개에 대해 동의한 인증
            휴대전화 번호만 공개합니다. 이메일과 상세 결제 상태는
            공개하지 않습니다.
          </p>
        </div>
        <div className="decision-actions">
          {connection.stage === "consent_required" ? (
            <Link
              className="button button-primary"
              href={`/introductions/${proposalId}/consent`}
            >
              연락처 공유 동의 확인
            </Link>
          ) : null}
          {connection.stage === "payment_available" ? (
            <Link
              className="button button-primary"
              href={`/introductions/${proposalId}/payment`}
            >
              회원님의 결제 진행
            </Link>
          ) : null}
          {connection.stage === "contact_available" ? (
            <Link
              className="button button-primary"
              href={`/introductions/${proposalId}/contact`}
            >
              동의된 연락처 확인
            </Link>
          ) : null}
          <Link className="button button-secondary" href="/introductions">
            받은 소개로 돌아가기
          </Link>
        </div>
        {connection.mayWithdrawConsent ? (
          <form action={withdrawContactConsentAction}>
            <input name="proposalId" type="hidden" value={proposalId} />
            <button className="button button-secondary" type="submit">
              결제 전 연락처 공유 동의 철회
            </button>
          </form>
        ) : null}
      </article>
    </section>
  );
}
