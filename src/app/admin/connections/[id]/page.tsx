import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import {
  addConnectionNoteAction,
  cancelConnectionAction,
  exceptionalRefundAction,
} from "@/features/connection/actions";
import { getConnectionConfig } from "@/features/connection/config";
import { getConnectionForStaff } from "@/features/connection/repository";

export const metadata: Metadata = { title: "연결 상세" };

function maskedReference(value: string | null): string {
  if (!value) return "없음";
  if (value.length < 12) return `${value.slice(0, 3)}…`;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

export default async function AdminConnectionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(["operator", "admin"]);
  const connectionId = z.string().uuid().safeParse((await params).id).data;
  if (!connectionId) notFound();
  const detail = await getConnectionForStaff({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    connectionId,
  });
  if (!detail) notFound();
  const config = getConnectionConfig();

  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">연결 상세</p>
          <h1>{detail.connection.status}</h1>
        </div>
        <Link href="/admin/connections">목록으로</Link>
      </header>
      <section className="admin-panel account-facts">
        <h2>운영 상태</h2>
        <dl>
          <div>
            <dt>제안 ID</dt>
            <dd>{detail.connection.proposalId}</dd>
          </div>
          <div>
            <dt>결제 기한</dt>
            <dd>
              {detail.connection.paymentDeadline?.toLocaleString("ko-KR") ??
                "미시작"}
            </dd>
          </div>
          <div>
            <dt>연락처 공개 승인 시각</dt>
            <dd>
              {detail.connection.contactReleasedAt?.toLocaleString("ko-KR") ??
                "미공개"}
            </dd>
          </div>
          <div>
            <dt>연락처 열람 횟수</dt>
            <dd>{detail.contactAccessCount}</dd>
          </div>
        </dl>
      </section>
      <section className="admin-panel">
        <h2>참여자별 결제 상태</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>참여자</th>
                <th>상태</th>
                <th>금액</th>
                <th>제공자 참조</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {detail.connection.obligations.map((obligation) => (
                <tr key={obligation.id}>
                  <td>{obligation.participantProfileId.slice(0, 8)}</td>
                  <td>{obligation.state}</td>
                  <td>
                    {obligation.amount.toLocaleString("ko-KR")}{" "}
                    {obligation.currency}
                  </td>
                  <td>{maskedReference(obligation.providerPaymentKey)}</td>
                  <td>
                    <Link href={`/admin/payments/${obligation.id}`}>
                      결제 상세
                    </Link>
                    {session.user.role === "admin" &&
                    obligation.state === "paid" ? (
                      <form action={exceptionalRefundAction}>
                        <input
                          name="obligationId"
                          type="hidden"
                          value={obligation.id}
                        />
                        <label className="field">
                          <span>예외 환불 사유</span>
                          <input
                            minLength={10}
                            name="reason"
                            required
                            type="text"
                          />
                        </label>
                        {config.provider === "fake" ? (
                          <select
                            aria-label="개발 환불 시나리오"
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
                          예외 환불 요청
                        </button>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="admin-panel">
        <h2>내부 메모와 에스컬레이션</h2>
        <p className="privacy-note">
          회원에게 노출되지 않습니다. 프로필이나 결제 금액은 여기서
          변경할 수 없습니다.
        </p>
        <form action={addConnectionNoteAction} className="admin-action-form">
          <input name="connectionId" type="hidden" value={connectionId} />
          <label className="field">
            <span>내부 메모</span>
            <textarea maxLength={2000} minLength={1} name="note" required />
          </label>
          <label className="checkbox-field">
            <input name="escalate" type="checkbox" value="yes" />
            <span>관리자 확인 필요로 표시</span>
          </label>
          <button className="button button-secondary" type="submit">
            메모 저장
          </button>
        </form>
      </section>
      {session.user.role === "admin" &&
      ["awaiting_contact_consent", "awaiting_payments", "partially_paid"].includes(
        detail.connection.status,
      ) ? (
        <section className="admin-panel">
          <h2>관리자 연결 취소</h2>
          <form action={cancelConnectionAction} className="admin-action-form">
            <input name="connectionId" type="hidden" value={connectionId} />
            <label className="field">
              <span>취소 사유</span>
              <textarea minLength={10} name="reason" required />
            </label>
            <button className="button button-secondary" type="submit">
              연결 취소 및 필요한 환불 시작
            </button>
          </form>
        </section>
      ) : null}
      <section className="admin-panel audit-list">
        <h2>감사 이력</h2>
        {detail.audits.map((audit) => (
          <article key={audit.id}>
            <div>
              <strong>{audit.action}</strong>
              <span>{JSON.stringify(audit.metadata)}</span>
            </div>
            <time>{audit.createdAt.toLocaleString("ko-KR")}</time>
          </article>
        ))}
      </section>
    </>
  );
}
