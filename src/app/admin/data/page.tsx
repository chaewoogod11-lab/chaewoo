import type { Metadata } from "next";

import { requireRole } from "@/features/auth/guard";
import { getDataGovernanceDashboard } from "@/features/lifecycle/repository";

export const metadata: Metadata = { title: "데이터 수명주기" };

export default async function AdminDataPage() {
  const session = await requireRole(["admin"]);
  const data = await getDataGovernanceDashboard(session.user.role);
  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">개인정보 운영</p>
          <h1>삭제·보존·내보내기</h1>
        </div>
      </header>
      <div className="admin-stat-grid">
        <article><span>삭제 요청</span><strong>{data.deletions.length}</strong></article>
        <article><span>내보내기 요청</span><strong>{data.exports.length}</strong></article>
        <article><span>수명주기 기록</span><strong>{data.recentEvents.length}</strong></article>
      </div>
      <section className="admin-panel">
        <h2>삭제 요청</h2>
        <div className="audit-list">
          {data.deletions.map((row) => (
            <article key={row.id}>
              <div><strong>{row.status}</strong><span>{row.userId}</span></div>
              <time>{row.eligibleAt.toLocaleString("ko-KR")}</time>
            </article>
          ))}
        </div>
      </section>
      <section className="admin-panel">
        <h2>내보내기 상태</h2>
        <div className="audit-list">
          {data.exports.map((row) => (
            <article key={row.id}>
              <div><strong>{row.status}</strong><span>{row.userId} · {row.failureCode ?? "정상"}</span></div>
              <time>{row.requestedAt.toLocaleString("ko-KR")}</time>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
