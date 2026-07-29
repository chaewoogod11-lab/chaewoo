import type { Metadata } from "next";
import Link from "next/link";

import { requireRole } from "@/features/auth/guard";
import { listModerationCases } from "@/features/safety/repository";

export const metadata: Metadata = { title: "안전 사건 대기열" };

export default async function SafetyCasesPage() {
  const session = await requireRole(["operator", "admin"]);
  const cases = await listModerationCases({
    actorUserId: session.user.id,
    actorRole: session.user.role,
  });
  return (
    <>
      <header className="admin-heading">
        <div><p className="eyebrow">안전 대기열</p><h1>조치가 필요한 사건</h1></div>
      </header>
      <div className="audit-list">
        {cases.map((row) => (
          <article key={row.case.id}>
            <div>
              <strong>{row.report.category} · {row.case.severity}</strong>
              <span>{row.case.status} · {row.case.firstViewedAt ? "첫 확인 완료" : "미확인"}</span>
            </div>
            <Link href={`/admin/safety/cases/${row.case.id}`}>사건 확인</Link>
          </article>
        ))}
      </div>
    </>
  );
}
