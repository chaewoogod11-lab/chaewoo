import type { Metadata } from "next";
import Link from "next/link";

import { requireRole } from "@/features/auth/guard";
import { markNotificationReadAction } from "@/features/matching/actions";
import { listOwnNotifications } from "@/features/matching/repository";

export const metadata: Metadata = { title: "알림" };

export default async function NotificationsPage() {
  const session = await requireRole(["member"]);
  const notifications = await listOwnNotifications(session.user.id);
  return (
    <section className="introductions-shell">
      <header className="step-heading"><p className="eyebrow">알림</p><h1>회원님께 필요한 소식만 전해요</h1><p>외부 메시지에는 소개 상세를 넣지 않으며, 현재는 앱 안에서만 안전하게 안내합니다.</p></header>
      <div className="notification-list">
        {notifications.map((item) => (
          <article className={item.readAt ? "" : "is-unread"} key={item.id}>
            <div><strong>{item.title}</strong><p>{item.body}</p><time>{item.createdAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</time></div>
            <div>
              {item.proposalId ? <Link href={`/introductions/${item.proposalId}`}>소개 보기</Link> : null}
              {!item.readAt ? <form action={markNotificationReadAction}><input name="notificationId" type="hidden" value={item.id} /><button className="button button-secondary">읽음</button></form> : null}
            </div>
          </article>
        ))}
        {notifications.length === 0 ? <p className="empty-state">아직 알림이 없습니다.</p> : null}
      </div>
      <Link className="button button-secondary" href="/dashboard">대시보드로 돌아가기</Link>
    </section>
  );
}
