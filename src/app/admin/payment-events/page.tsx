import type { Metadata } from "next";

import { requireRole } from "@/features/auth/guard";
import { listPaymentEventsForAdmin } from "@/features/connection/repository";

export const metadata: Metadata = { title: "결제 이벤트 조정" };

export default async function AdminPaymentEventsPage() {
  const session = await requireRole(["admin"]);
  const events = await listPaymentEventsForAdmin(session.user.role);

  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">관리자 전용</p>
          <h1>결제 이벤트 조정</h1>
        </div>
      </header>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>이벤트</th>
              <th>종류</th>
              <th>상태</th>
              <th>주문</th>
              <th>재시도</th>
              <th>오류</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr key={event.id}>
                <td>{event.providerEventId}</td>
                <td>{event.eventType}</td>
                <td>{event.status}</td>
                <td>{event.orderId ?? "없음"}</td>
                <td>{event.retryCount}</td>
                <td>{event.failureCode ?? "없음"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
