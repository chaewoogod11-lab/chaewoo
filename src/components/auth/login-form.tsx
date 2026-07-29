"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { authClient } from "@/features/auth/client";
import { loginSchema } from "@/features/auth/validation";

export function LoginForm() {
  const router = useRouter();
  const [message, setMessage] = useState<string>();
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(undefined);

    const data = new FormData(event.currentTarget);
    const parsed = loginSchema.safeParse({
      email: data.get("email"),
      password: data.get("password"),
      rememberMe: data.get("rememberMe") === "on",
    });

    if (!parsed.success) {
      setMessage("이메일과 비밀번호를 확인해주세요.");
      return;
    }

    setIsPending(true);

    try {
      const { error } = await authClient.signIn.email(parsed.data);

      if (error) {
        setMessage(
          error.status === 429
            ? "로그인 시도가 너무 많습니다. 잠시 후 다시 시도해주세요."
            : "이메일 또는 비밀번호가 올바르지 않거나 휴대전화 인증이 필요합니다.",
        );
        return;
      }

      router.replace("/dashboard");
      router.refresh();
    } finally {
      setIsPending(false);
    }
  }

  return (
    <form method="post" onSubmit={handleSubmit}>
      <div className="field-grid">
        <label className="field field-full">
          <span>이메일</span>
          <input
            autoComplete="email"
            name="email"
            required
            type="email"
          />
        </label>
        <label className="field field-full">
          <span>비밀번호</span>
          <input
            autoComplete="current-password"
            maxLength={128}
            minLength={15}
            name="password"
            required
            type="password"
          />
        </label>
      </div>

      <div className="consent-group">
        <label className="checkbox-field">
          <input name="rememberMe" type="checkbox" />
          <span>이 기기에서 로그인 상태 유지</span>
        </label>
      </div>

      {message ? (
        <p aria-live="polite" className="form-message">
          {message}
        </p>
      ) : null}

      <div className="form-actions">
        <button className="button button-primary" disabled={isPending}>
          {isPending ? "확인하는 중…" : "로그인"}
        </button>
        <Link className="button button-secondary" href="/verify-phone">
          휴대전화 인증
        </Link>
      </div>
      <p className="auth-footer">
        <Link href="/forgot-password">비밀번호를 잊으셨나요?</Link>
      </p>
    </form>
  );
}
