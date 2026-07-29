import type { Metadata } from "next";

import { AuthCard } from "@/components/auth/auth-card";
import { LogoutButton } from "@/components/auth/logout-button";

export const metadata: Metadata = {
  title: "계정 이용 제한",
};

export default function AccountUnavailablePage() {
  return (
    <AuthCard
      title="현재 계정을 이용할 수 없습니다"
      description="계정 상태 확인이 필요합니다. 고객지원에 문의해주세요."
    >
      <LogoutButton />
    </AuthCard>
  );
}
