"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/features/auth/client";

type DemoAccount = {
  key: string;
  label: string;
  email: string;
  role: string;
};

export function DemoLoginButtons({
  accounts,
  password,
}: {
  accounts: readonly DemoAccount[];
  password: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<string>();
  const [message, setMessage] = useState<string>();

  async function login(account: DemoAccount) {
    setPending(account.key);
    setMessage(undefined);
    try {
      await authClient.signOut();
      const { error } = await authClient.signIn.email({
        email: account.email,
        password,
        rememberMe: false,
      });
      if (error) {
        setMessage("가상 계정 로그인에 실패했습니다. 데모 초기화를 다시 실행해주세요.");
        return;
      }
      router.push(account.role === "member" ? "/dashboard" : "/admin");
      router.refresh();
    } finally {
      setPending(undefined);
    }
  }

  return (
    <>
      <div className="demo-account-grid">
        {accounts.map((account) => (
          <button
            className="button button-secondary"
            disabled={Boolean(pending)}
            key={account.key}
            onClick={() => login(account)}
            type="button"
          >
            {pending === account.key ? "로그인 중…" : account.label}
          </button>
        ))}
      </div>
      {message ? (
        <p aria-live="polite" className="form-message">
          {message}
        </p>
      ) : null}
    </>
  );
}
