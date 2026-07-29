"use client";

import { useState } from "react";

export function ContactCopyButton({ phoneNumber }: { phoneNumber: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(phoneNumber);
    setCopied(true);
  }

  return (
    <button className="button button-primary" onClick={copy} type="button">
      {copied ? "복사했습니다" : "휴대전화 번호 복사"}
    </button>
  );
}
