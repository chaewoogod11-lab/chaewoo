import type { Metadata } from "next";
import Link from "next/link";

import { listProposalsForStaff } from "@/features/matching/repository";

export const metadata: Metadata = { title: "소개 제안 목록" };

const labels: Record<string, string> = {
  draft: "초안",
  ready: "전송 준비",
  sent: "응답 대기",
  mutually_accepted: "상호 수락",
  declined: "연결되지 않음",
  expired: "만료",
  cancelled: "운영 취소",
};

export default async function ProposalListPage() {
  const proposals = await listProposalsForStaff();
  return (
    <>
      <header className="admin-heading">
        <div><p className="eyebrow">제안 운영</p><h1>비공개 소개 제안</h1><p>회원 응답은 운영자·관리자만 함께 확인할 수 있습니다.</p></div>
        <Link className="button button-primary" href="/admin/matching/candidates">새 후보 찾기</Link>
      </header>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>상태</th><th>회원 A</th><th>회원 B</th><th>생성</th><th>만료</th><th /></tr></thead>
          <tbody>
            {proposals.map((proposal) => (
              <tr key={proposal.id}>
                <td><span className={`status-pill proposal-${proposal.status}`}>{labels[proposal.status] ?? proposal.status}</span></td>
                <td><small>{proposal.memberAProfileId}</small></td>
                <td><small>{proposal.memberBProfileId}</small></td>
                <td>{proposal.createdAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</td>
                <td>{proposal.expiresAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</td>
                <td><Link href={`/admin/matching/proposals/${proposal.id}`}>열기</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
        {proposals.length === 0 ? <p className="empty-state">아직 소개 제안이 없습니다.</p> : null}
      </div>
    </>
  );
}

