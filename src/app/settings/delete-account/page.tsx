import type { Metadata } from "next";

import { getProductConfig } from "@/config/product";
import { requireRole } from "@/features/auth/guard";
import { requestDeletionAction } from "@/features/lifecycle/actions";
import { getOwnDeletionRequest } from "@/features/lifecycle/repository";

export const metadata: Metadata = { title: "계정 삭제 요청" };

export default async function DeleteAccountPage() {
  const session = await requireRole(["member"]);
  const enabled = getProductConfig().features.accountDeletion;
  const existing = await getOwnDeletionRequest(session.user.id);
  return (
    <section className="dashboard">
      <p className="eyebrow">계정 삭제</p>
      <h1>계정 삭제를 요청할 수 있어요</h1>
      <div className="privacy-explanation">
        <strong>요청 즉시 새 매칭이 중단됩니다.</strong>
        <p>
          진행 중인 소개는 안전하게 종료하고, 결제·환불이 진행 중인 연결은
          지원팀 확인 대상으로 전환합니다. 금융, 안전 신고, 접촉 열람,
          감사 기록은 법적 의무와 분쟁 대응을 위해 필요한 기간 동안
          보존됩니다.
        </p>
      </div>
      {!enabled ? (
        <div className="form-message" role="status">
          온라인 계정 삭제 요청은 현재 운영 준비 중입니다. 지원 요청을 통해
          삭제 절차를 문의해주세요.
        </div>
      ) : existing &&
      ["requested", "scheduled", "anonymized"].includes(existing.status) ? (
        <article className="settings-card">
          <h2>현재 상태: {existing.status}</h2>
          <p>
            예정 처리일:{" "}
            {existing.eligibleAt.toLocaleDateString("ko-KR", {
              timeZone: "Asia/Seoul",
            })}
          </p>
        </article>
      ) : (
        <form action={requestDeletionAction} className="settings-card">
          <label className="field">
            <span>요청 사유 (선택)</span>
            <textarea maxLength={1000} name="reason" rows={5} />
          </label>
          <label className="field">
            <span>확인 문구: 계정 삭제를 요청합니다</span>
            <input
              autoComplete="off"
              name="confirmation"
              pattern="계정 삭제를 요청합니다"
              required
            />
          </label>
          <button className="button button-secondary" type="submit">
            계정 삭제 요청
          </button>
        </form>
      )}
    </section>
  );
}
