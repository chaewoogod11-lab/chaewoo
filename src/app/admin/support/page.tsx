import type { Metadata } from "next";
import Link from "next/link";

import { requireRole } from "@/features/auth/guard";
import { listSupportRequestsForStaff } from "@/features/support/repository";

export const metadata: Metadata = { title: "지원 운영" };

export default async function AdminSupportPage() {
  const session = await requireRole(["operator", "admin"]);
  const requests = await listSupportRequestsForStaff(session.user.role);
  return (
    <>
      <header className="admin-heading"><div><p className="eyebrow">지원 대기열</p><h1>회원 지원 요청</h1></div></header>
      <div className="audit-list">
        {requests.map((request) => (
          <article key={request.id}>
            <div><strong>{request.subject}</strong><span>{request.category} · {request.status}</span></div>
            <Link href={`/admin/support/${request.id}`}>처리</Link>
          </article>
        ))}
      </div>
    </>
  );
}
