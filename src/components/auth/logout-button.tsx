"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/features/auth/client";

export function LogoutButton() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function logout() {
    setIsPending(true);
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <button
      className="button button-secondary"
      disabled={isPending}
      onClick={logout}
      type="button"
    >
      {isPending ? "로그아웃 중…" : "로그아웃"}
    </button>
  );
}
