import type { Metadata } from "next";
import Link from "next/link";

import { requireRole } from "@/features/auth/guard";
import {
  expireDueProposals,
  listOwnProposals,
} from "@/features/matching/repository";

export const metadata: Metadata = { title: "받은 소개" };

function memberStatus(
  status: string,
  ownResponse: string,
): { label: string; body: string } {
  if (status === "mutually_accepted") {
    return { label: "소개 완료", body: "두 분 모두 소개를 원하셨어요." };
  }
  if (status === "declined" || status === "cancelled") {
    return { label: "소개가 연결되지 않음", body: "이번 소개는 최종적으로 연결되지 않았습니다." };
  }
  if (status === "expired") {
    return { label: "소개 만료", body: "확인 기간이 지나 이번 소개가 종료되었습니다." };
  }
  if (ownResponse === "accepted") {
    return { label: "소개 결정 대기", body: "소개 의사를 전달했습니다. 상대방도 프로필을 확인하고 있습니다." };
  }
  return { label: "새 소개 도착", body: "회원님께 소개해드리고 싶은 분이 있습니다." };
}

export default async function IntroductionsPage() {
  const session = await requireRole(["member"]);
  await expireDueProposals();
  const proposals = await listOwnProposals(session.user.id);
  return (
    <section className="introductions-shell">
      <header className="step-heading">
        <p className="eyebrow">받은 소개</p>
        <h1>천천히 살펴보고 결정해주세요</h1>
        <p>각 소개는 운영자가 두 분의 프로필을 직접 살펴보고 이유를 작성해 전달합니다. 상대방의 응답은 서로에게 공개되지 않습니다.</p>
      </header>
      <div className="introduction-list">
        {proposals.map((proposal) => {
          const copy = memberStatus(proposal.status, proposal.ownResponse);
          return (
            <Link href={`/introductions/${proposal.id}`} key={proposal.id}>
              <div><span className={`status-pill proposal-${proposal.status}`}>{copy.label}</span><h2>{proposal.preview.displayName}님과의 소개</h2><p>{copy.body}</p></div>
              <time>{proposal.sentAt?.toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })}</time>
            </Link>
          );
        })}
        {proposals.length === 0 ? <div className="empty-state"><p>아직 도착한 소개가 없습니다.</p><span>소개할 이유가 충분한 분을 찾으면 알려드릴게요.</span></div> : null}
      </div>
      <Link className="button button-secondary" href="/dashboard">대시보드로 돌아가기</Link>
    </section>
  );
}
