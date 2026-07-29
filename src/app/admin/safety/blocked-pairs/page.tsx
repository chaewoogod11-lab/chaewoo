import type { Metadata } from "next";

import { requireRole } from "@/features/auth/guard";
import { listBlockedPairsForStaff } from "@/features/safety/repository";

export const metadata: Metadata = { title: "차단된 페어" };

export default async function BlockedPairsPage() {
  const session = await requireRole(["operator", "admin"]);
  const rows = await listBlockedPairsForStaff(session.user.role);
  return (
    <>
      <header className="admin-heading"><div><p className="eyebrow">재소개 방지</p><h1>차단된 페어</h1></div></header>
      <p className="privacy-note">
        운영자 화면에는 누가 차단했는지 표시하지 않습니다. 관리자도 사건
        처리에 필요한 경우에만 출처를 확인합니다.
      </p>
      <div className="audit-list">
        {rows.map((row) => (
          <article key={`${row.pairKey}:${row.createdAt.toISOString()}`}>
            <div><strong>{row.pairKey}</strong><span>proposal {row.proposalId ?? "없음"}</span></div>
            <time>{row.createdAt.toLocaleString("ko-KR")}</time>
          </article>
        ))}
      </div>
    </>
  );
}
