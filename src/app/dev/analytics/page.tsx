import type { Metadata } from "next";

import { listRecentAnalyticsEvents } from "@/features/analytics/repository";
import { requireRole } from "@/features/auth/guard";
import { requireDemoAccess } from "@/features/demo/access";

export const metadata: Metadata = { title: "개발 분석 이벤트" };

export default async function DevelopmentAnalyticsPage() {
  requireDemoAccess();
  await requireRole(["admin"]);
  const events = await listRecentAnalyticsEvents();
  return (
    <section className="dev-shell">
      <header className="dev-heading">
        <div><p className="eyebrow">개발 전용</p><h1>제품 분석 이벤트</h1><p>전화번호, 이메일, 이름, 설문 답변, 사진, 신고 설명은 저장하지 않습니다.</p></div>
      </header>
      <section className="admin-panel">
        <div className="audit-list">
          {events.length === 0 ? <p className="empty-state">아직 이벤트가 없습니다.</p> : events.map((event) => (
            <article key={event.id}>
              <div>
                <strong>{event.eventName}</strong>
                <span>{event.route ?? "경로 없음"} · {JSON.stringify(event.properties)}</span>
              </div>
              <time dateTime={event.occurredAt.toISOString()}>{event.occurredAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</time>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}
