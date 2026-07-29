import type { Metadata } from "next";
import Link from "next/link";

import { requireRole } from "@/features/auth/guard";
import { listConnectionsForStaff } from "@/features/connection/repository";

export const metadata: Metadata = { title: "연결 운영" };

export default async function AdminConnectionsPage() {
  const session = await requireRole(["operator", "admin"]);
  const connections = await listConnectionsForStaff(session.user.role);

  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">연결 운영</p>
          <h1>결제와 연락처 연결 상태</h1>
        </div>
      </header>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>연결</th>
              <th>상태</th>
              <th>결제 기한</th>
              <th>연락처 공개</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {connections.map((connection) => (
              <tr key={connection.id}>
                <td>
                  <strong>{connection.id.slice(0, 8)}</strong>
                  <small>제안 {connection.proposalId.slice(0, 8)}</small>
                </td>
                <td>{connection.status}</td>
                <td>
                  {connection.paymentDeadline?.toLocaleString("ko-KR") ??
                    "동의 대기"}
                </td>
                <td>{connection.contactReleasedAt ? "허용됨" : "미공개"}</td>
                <td>
                  <Link href={`/admin/connections/${connection.id}`}>
                    상세 보기
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
