import type { Metadata } from "next";

import { AuthCard } from "@/components/auth/auth-card";
import { getProductConfig } from "@/config/product";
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
  const demo = getProductConfig().features.founderDemo;

  return (
    <AuthCard
      title="휴대전화를 인증해주세요"
      description="실제 사용자인지 확인하기 위해 6자리 인증번호를 입력해주세요. 인증번호는 5분 동안 유효합니다."
    >
      {demo ? (
        <p className="form-message form-message-success" role="status">
          개발용 가상 인증입니다. 실제 SMS는 발송되지 않으며 인증번호는
          창업자 데모 센터에서 확인할 수 있습니다.
        </p>
      ) : null}
      <VerifyPhoneForm initialPhone={phone} />
    </AuthCard>
  );
}
