import type { Metadata } from "next";
import Link from "next/link";

import {
  listCandidatePool,
  listProposalsForStaff,
} from "@/features/matching/repository";

export const metadata: Metadata = { title: "소개 운영" };

export default async function MatchingAdminPage() {
  const [candidates, proposals] = await Promise.all([
    listCandidatePool({}),
    listProposalsForStaff(),
  ]);
  const counts = proposals.reduce<Record<string, number>>((result, proposal) => {
    result[proposal.status] = (result[proposal.status] ?? 0) + 1;
    return result;
  }, {});

  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">소개 운영</p>
          <h1>신중하게 고르는 소개</h1>
          <p>승인된 두 프로필을 비교하고, 각 회원에게 전할 이유를 직접 작성합니다.</p>
        </div>
        <Link className="button button-primary" href="/admin/matching/candidates">
          후보 찾기
        </Link>
      </header>
      <div className="admin-stat-grid">
        <article><span>활성 후보</span><strong>{candidates.filter((item) => !item.hasActiveProposal).length}</strong></article>
        <article><span>초안·준비</span><strong>{(counts.draft ?? 0) + (counts.ready ?? 0)}</strong></article>
        <article><span>응답 대기</span><strong>{counts.sent ?? 0}</strong></article>
        <article><span>상호 수락</span><strong>{counts.mutually_accepted ?? 0}</strong></article>
      </div>
      <section className="admin-panel matching-entry-grid">
        <Link href="/admin/matching/candidates">
          <strong>후보 풀과 상호 자격 확인</strong>
          <span>하드 조건을 양방향으로 검사하고 대기 기간과 내부 지표를 함께 봅니다.</span>
        </Link>
        <Link href="/admin/matching/proposals">
          <strong>제안 상태와 감사 이력</strong>
          <span>초안부터 종료까지 운영 상태를 확인하고 필요한 조치를 수행합니다.</span>
        </Link>
      </section>
    </>
  );
}

