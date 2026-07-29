import type { Metadata } from "next";
import Link from "next/link";

import { requireRole } from "@/features/auth/guard";
import {
  listModerationCases,
  listSanctionsForStaff,
} from "@/features/safety/repository";

export const metadata: Metadata = { title: "안전 운영" };

export default async function SafetyDashboardPage() {
  const session = await requireRole(["operator", "admin"]);
  const [cases, sanctions] = await Promise.all([
    listModerationCases({
      actorUserId: session.user.id,
      actorRole: session.user.role,
    }),
    listSanctionsForStaff(session.user.role),
  ]);
  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">Trust &amp; Safety</p>
          <h1>안전 운영 대시보드</h1>
        </div>
      </header>
      <div className="admin-stat-grid">
        <article><span>열린 사건</span><strong>{cases.filter((row) => !["resolved", "dismissed"].includes(row.case.status)).length}</strong></article>
        <article><span>긴급</span><strong>{cases.filter((row) => row.case.severity === "urgent").length}</strong></article>
        <article><span>활성 제재</span><strong>{sanctions.filter((row) => row.status === "active").length}</strong></article>
      </div>
      <div className="admin-panel">
        <Link href="/admin/safety/cases">사건 대기열</Link>{" · "}
        <Link href="/admin/safety/reports">신고 요약</Link>{" · "}
        <Link href="/admin/safety/blocked-pairs">차단된 페어</Link>{" · "}
        <Link href="/admin/safety/sanctions">제재 기록</Link>
      </div>
    </>
  );
}
