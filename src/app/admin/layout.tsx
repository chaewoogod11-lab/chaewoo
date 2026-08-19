import Link from "next/link";
import type { ReactNode } from "react";

import { requireRole } from "@/features/auth/guard";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await requireRole(["operator", "admin"]);
  return (
    <section className="admin-shell">
      <aside className="admin-nav">
        <div>
          <span className="admin-kicker">운영 도구</span>
          <strong>{session.user.name}</strong>
          <small>{session.user.role === "admin" ? "관리자" : "운영자"}</small>
        </div>
        <nav aria-label="운영 메뉴">
          <span>Overview</span>
          <Link href="/admin">현황</Link>
          <span>Members</span>
          <Link href="/admin/members">회원 프로필</Link>
          <Link href="/admin/reviews">검수 대기열</Link>
          <span>Introductions</span>
          <Link href="/admin/matching">소개 운영</Link>
          <Link href="/admin/connections">연결 운영</Link>
          <span>Finance</span>
          <Link href="/admin/payments">결제 운영</Link>
          <Link href="/admin/refunds">환불 운영</Link>
          <span>Trust & operations</span>
          <Link href="/admin/safety">안전 운영</Link>
          <Link href="/admin/support">지원 요청</Link>
          <Link href="/admin/operations">운영 작업</Link>
          {session.user.role === "admin" ? (
            <Link href="/admin/data">데이터 수명주기</Link>
          ) : null}
          {session.user.role === "admin" ? (
            <Link href="/admin/payment-events">결제 이벤트</Link>
          ) : null}
          <Link href="/">서비스 홈</Link>
        </nav>
      </aside>
      <div className="admin-content">{children}</div>
    </section>
  );
}
