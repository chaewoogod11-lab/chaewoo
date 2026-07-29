import type { Metadata } from "next";
import Link from "next/link";

import {
  getAdminSummary,
  getRecentAuditEvents,
} from "@/features/profile/repository";

export const metadata: Metadata = { title: "운영 현황" };

const statusLabels: Record<string, string> = {
  draft: "작성 중",
  submitted: "제출됨",
  under_review: "검수 중",
  changes_requested: "수정 요청",
  approved: "승인",
  rejected: "거절",
  paused: "일시정지",
};

export default async function AdminPage() {
  const [summary, audits] = await Promise.all([
    getAdminSummary(),
    getRecentAuditEvents(12),
  ]);

  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">운영 현황</p>
          <h1>프로필 검수 센터</h1>
        </div>
        <Link className="button button-primary" href="/admin/reviews">
          검수 대기열 보기
        </Link>
      </header>
      <div className="admin-stat-grid">
        {Object.entries(statusLabels).map(([status, label]) => (
          <article key={status}>
            <span>{label}</span>
            <strong>{summary[status] ?? 0}</strong>
          </article>
        ))}
      </div>
      <section className="admin-panel">
        <div className="panel-heading">
          <h2>최근 감사 기록</h2>
          <span>내용 원문은 기록하지 않습니다</span>
        </div>
        {audits.length === 0 ? (
          <p className="empty-state">아직 기록된 운영 작업이 없습니다.</p>
        ) : (
          <div className="audit-list">
            {audits.map((event) => (
              <article key={event.id}>
                <div>
                  <strong>{event.action}</strong>
                  <span>{event.targetType} · {event.targetId}</span>
                </div>
                <time dateTime={event.createdAt.toISOString()}>
                  {event.createdAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}
                </time>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
