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
          <Link href="/privacy">개인정보 처리 안내</Link>
          <Link href="/terms">이용약관</Link>
        </div>
        <p className="privacy-note">
          정보 정정, 프로필 삭제 또는 계정 탈퇴는 현재 운영자에게 요청해주세요.
          삭제 요청은 보존 의무와 안전 기록을 확인한 뒤 처리합니다.
        </p>
        <LogoutButton />
      </div>
    </section>
  );
}
