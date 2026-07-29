import type { Metadata } from "next";

import { requireRole } from "@/features/auth/guard";
import { retryRefundAction } from "@/features/connection/actions";
import { getConnectionConfig } from "@/features/connection/config";
import { listRefundsForStaff } from "@/features/connection/repository";

export const metadata: Metadata = { title: "환불 운영" };

export default async function AdminRefundsPage() {
  const session = await requireRole(["operator", "admin"]);
  const refunds = await listRefundsForStaff(session.user.role);
  const config = getConnectionConfig();

  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">환불 운영</p>
          <h1>환불과 재조정 대기열</h1>
        </div>
      </header>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>환불</th>
              <th>종류</th>
              <th>상태</th>
              <th>금액</th>
              <th>오류 코드</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {refunds.map((refund) => (
              <tr key={refund.id}>
                <td>{refund.id.slice(0, 8)}</td>
                <td>{refund.kind}</td>
                <td>{refund.status}</td>
                <td>
                  {refund.amount.toLocaleString("ko-KR")} {refund.currency}
                </td>
                <td>{refund.failureCode ?? "없음"}</td>
                <td>
                  {session.user.role === "admin" &&
                  refund.status === "failed" ? (
                    <form action={retryRefundAction}>
                      <input
                        name="refundRequestId"
                        type="hidden"
                        value={refund.id}
                      />
                      {config.provider === "fake" ? (
                        <select
                          aria-label="개발 환불 재시도 시나리오"
                          name="fakeScenario"
                        >
                          <option value="refund_success">환불 성공</option>
                          <option value="refund_failure">환불 실패</option>
                        </select>
                      ) : null}
                      <button
                        className="button button-secondary"
                        type="submit"
                      >
                        재시도
                      </button>
                    </form>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
