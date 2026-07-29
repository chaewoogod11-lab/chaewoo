import type { Metadata } from "next";
import Link from "next/link";

import { LogoutButton } from "@/components/auth/logout-button";
import { requireVerifiedSession } from "@/features/auth/guard";

export const metadata: Metadata = { title: "설정" };

export default async function SettingsPage() {
  const session = await requireVerifiedSession();
  return (
    <section className="dashboard settings-page">
      <p className="eyebrow">설정</p>
      <h1>계정과 개인정보</h1>
      <div className="settings-card">
        <dl>
          <div>
            <dt>이메일</dt>
            <dd>{session.user.email}</dd>
          </div>
          <div>
            <dt>휴대전화 인증</dt>
            <dd>{session.user.phoneNumberVerified ? "완료" : "미완료"}</dd>
          </div>
          <div>
            <dt>계정 상태</dt>
            <dd>{session.user.accountStatus === "active" ? "정상" : "이용 제한"}</dd>
          </div>
        </dl>
        <div className="settings-links">
          <Link href="/settings/data-export">내 데이터 내보내기</Link>
          <Link href="/settings/delete-account">계정 삭제 요청</Link>
          <Link href="/privacy">개인정보 처리 안내</Link>
          <Link href="/terms">이용약관</Link>
        </div>
        <p className="privacy-note">
          계정 삭제를 요청하면 새 매칭은 즉시 중단됩니다. 금융·안전·감사
          기록은 법적 의무와 분쟁 대응에 필요한 기간 동안 분리 보존될 수
          있습니다.
        </p>
        <LogoutButton />
      </div>
    </section>
  );
}
