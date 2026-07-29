import type { Metadata } from "next";

import { AuthCard } from "@/components/auth/auth-card";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "비밀번호 재설정",
};

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="비밀번호를 다시 설정할게요"
      description="가입할 때 인증한 휴대전화로 본인 확인을 진행합니다."
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
