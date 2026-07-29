import type { Metadata } from "next";
import Link from "next/link";

import { AuthCard } from "@/components/auth/auth-card";
import { SignupForm } from "@/components/auth/signup-form";
import { getProductConfig } from "@/config/product";

export const metadata: Metadata = {
  title: "회원가입",
};

export default function SignupPage() {
  const config = getProductConfig();

  return (
    <AuthCard
      title="먼저 기본 정보를 알려주세요"
      description="이 정보는 본인 확인과 매칭을 위해 사용됩니다. 실명과 연락처는 다른 회원에게 바로 공개되지 않습니다."
    >
      <SignupForm
        activityRegions={config.profile.activityRegions}
        minimumAge={config.profile.minimumMemberAge}
      />
      <p className="auth-footer">
        이미 가입하셨나요? <Link href="/login">로그인</Link>
      </p>
    </AuthCard>
  );
}
