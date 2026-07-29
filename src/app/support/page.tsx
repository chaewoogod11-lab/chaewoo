import type { Metadata } from "next";
import Link from "next/link";

import { requireRole } from "@/features/auth/guard";
import { listOwnSupportRequests } from "@/features/support/repository";

export const metadata: Metadata = { title: "지원 요청" };

export default async function SupportPage() {
  const session = await requireRole(["member"]);
  const requests = await listOwnSupportRequests(session.user.id);
  return (
    <section className="dashboard">
      <header className="dashboard-heading">
        <div>
          <p className="eyebrow">지원</p>
          <h1>도움이 필요한 내용을 알려주세요</h1>
        </div>
        <Link className="button button-primary" href="/support/new">
          새 지원 요청
        </Link>
      </header>
      <div className="audit-list">
        {requests.length === 0 ? (
          <p className="empty-state">접수한 지원 요청이 없습니다.</p>
        ) : (
          requests.map((request) => (
            <article key={request.id}>
              <div>
                <strong>{request.subject}</strong>
                <span>{request.status}</span>
              </div>
              <Link href={`/support/${request.id}`}>내용 보기</Link>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
