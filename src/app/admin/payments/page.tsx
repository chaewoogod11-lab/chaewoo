import type { Metadata } from "next";
import Link from "next/link";

import { requireRole } from "@/features/auth/guard";
import { listPaymentsForStaff } from "@/features/connection/repository";

export const metadata: Metadata = { title: "결제 운영" };

function maskedReference(value: string | null): string {
  return value ? `${value.slice(0, 6)}…${value.slice(-4)}` : "없음";
}

export default async function AdminPaymentsPage() {
  const session = await requireRole(["operator", "admin"]);
  const payments = await listPaymentsForStaff(session.user.role);

  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">결제 운영</p>
          <h1>참여자별 결제 의무</h1>
        </div>
      </header>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>결제</th>
              <th>상태</th>
              <th>금액</th>
              <th>제공자</th>
              <th>참조</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {payments.map((payment) => (
              <tr key={payment.id}>
                <td>
                  <strong>{payment.id.slice(0, 8)}</strong>
                  <small>연결 {payment.connectionId.slice(0, 8)}</small>
                </td>
                <td>{payment.state}</td>
                <td>
                  {payment.amount.toLocaleString("ko-KR")} {payment.currency}
                </td>
                <td>{payment.provider}</td>
                <td>{maskedReference(payment.providerReference)}</td>
                <td>
                  <Link href={`/admin/payments/${payment.id}`}>상세 보기</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
