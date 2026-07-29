import type { Metadata } from "next";

import { AuthCard } from "@/components/auth/auth-card";
import { VerifyPhoneForm } from "@/components/auth/verify-phone-form";

export const metadata: Metadata = {
  title: "휴대전화 인증",
};

export default async function VerifyPhonePage({
  searchParams,
}: {
  searchParams: Promise<{ phone?: string }>;
}) {
  const { phone = "" } = await searchParams;

  return (
    <AuthCard
      title="휴대전화를 인증해주세요"
      description="실제 사용자인지 확인하기 위해 6자리 인증번호를 입력해주세요. 인증번호는 5분 동안 유효합니다."
    >
      <VerifyPhoneForm initialPhone={phone} />
    </AuthCard>
  );
}
