import type { Metadata } from "next";

import { getProductConfig } from "@/config/product";
import { requireRole } from "@/features/auth/guard";
import { requestDataExportAction } from "@/features/lifecycle/actions";
import { listOwnDataExports } from "@/features/lifecycle/repository";

export const metadata: Metadata = { title: "내 데이터 내보내기" };

export default async function DataExportPage() {
  const session = await requireRole(["member"]);
  const enabled = getProductConfig().features.dataExport;
  const exports = await listOwnDataExports(session.user.id);
  return (
    <section className="dashboard">
      <p className="eyebrow">개인정보 권리</p>
      <h1>내 데이터 내보내기</h1>
      <p className="lead">
        비동기로 안전한 JSON 파일을 만듭니다. 상대 회원의 비공개 응답,
        피드백, 운영 메모는 포함하지 않습니다.
      </p>
      {!enabled ? (
        <div className="form-message" role="status">
          데이터 내보내기 기능은 현재 운영 준비 중입니다. 기존 요청 기록은
          그대로 보존됩니다.
        </div>
      ) : (
      <form action={requestDataExportAction} className="settings-card">
        <label className="field">
          <span>확인 문구: 내 데이터 내보내기</span>
          <input
            autoComplete="off"
            name="confirmation"
            pattern="내 데이터 내보내기"
            required
          />
        </label>
        <button className="button button-primary" type="submit">
          내보내기 요청
        </button>
      </form>
      )}
      <div className="audit-list">
        {exports.map((item) => (
          <article key={item.id}>
            <div>
              <strong>{item.status}</strong>
              <span>{item.requestedAt.toLocaleString("ko-KR")}</span>
            </div>
            {item.downloadUrl ? (
              <a href={item.downloadUrl}>보호된 파일 내려받기</a>
            ) : (
              <span>준비 중 또는 만료됨</span>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
