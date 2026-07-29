import type { Metadata } from "next";
import Link from "next/link";

import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "로그인",
};

export default function LoginPage() {
  return (
    <AuthCard
      title="다시 만나서 반가워요"
      description="가입한 이메일과 비밀번호로 로그인해주세요."
    >
      <LoginForm />
      <p className="auth-footer">
        처음이신가요? <Link href="/signup">무료로 가입하기</Link>
      </p>
    </AuthCard>
  );
}
