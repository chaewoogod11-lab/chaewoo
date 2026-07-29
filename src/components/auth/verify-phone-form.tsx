"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { authClient } from "@/features/auth/client";
import {
  normalizeKoreanMobileNumber,
  otpSchema,
  passwordResetRequestSchema,
} from "@/features/auth/validation";

export function VerifyPhoneForm({ initialPhone = "" }: { initialPhone?: string }) {
  const router = useRouter();
  const [phoneNumber, setPhoneNumber] = useState(initialPhone);
  const [message, setMessage] = useState<string>();
  const [isPending, setIsPending] = useState(false);

  async function requestCode() {
    setMessage(undefined);
    const parsed = passwordResetRequestSchema.safeParse({ phoneNumber });

    if (!parsed.success) {
      setMessage("올바른 국내 휴대전화 번호를 입력해주세요.");
      return;
    }

    setIsPending(true);

    try {
      const { error } = await authClient.phoneNumber.sendOtp({
        phoneNumber: parsed.data.phoneNumber,
      });
      setMessage(
        error
          ? "인증 문자를 보내지 못했습니다. 잠시 후 다시 시도해주세요."
          : "인증 문자를 보냈습니다. 5분 안에 입력해주세요.",
      );
      setPhoneNumber(parsed.data.phoneNumber);
    } finally {
      setIsPending(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(undefined);

    const data = new FormData(event.currentTarget);
    const parsed = otpSchema.safeParse({
      phoneNumber,
      code: data.get("code"),
    });

    if (!parsed.success) {
      setMessage("휴대전화 번호와 6자리 인증번호를 확인해주세요.");
      return;
    }

    setIsPending(true);

    try {
      const { error } = await authClient.phoneNumber.verify({
        phoneNumber: parsed.data.phoneNumber,
        code: parsed.data.code,
        disableSession: false,
        updatePhoneNumber: false,
      });

      if (error) {
        setMessage(
          error.status === 429 || error.status === 403
            ? "인증 시도 횟수를 초과했습니다. 새 인증번호를 요청해주세요."
            : "인증번호가 올바르지 않거나 만료되었습니다.",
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
    <form onSubmit={verifyCode}>
      <div className="field-grid">
        <label className="field field-full">
          <span>휴대전화</span>
          <input
            autoComplete="tel"
            inputMode="tel"
            name="phoneNumber"
            onChange={(event) => setPhoneNumber(event.target.value)}
            placeholder="010-1234-5678"
            required
            value={phoneNumber}
          />
        </label>
        <label className="field field-full">
          <span>인증번호</span>
          <input
            autoComplete="one-time-code"
            inputMode="numeric"
            maxLength={6}
            minLength={6}
            name="code"
            pattern="[0-9]{6}"
            required
          />
        </label>
      </div>

      {message ? (
        <p
          aria-live="polite"
          className={
            message.startsWith("인증 문자를 보냈")
              ? "form-message form-message-success"
              : "form-message"
          }
        >
          {message}
        </p>
      ) : null}

      <div className="form-actions">
        <button className="button button-primary" disabled={isPending}>
          {isPending ? "확인하는 중…" : "인증 완료하기"}
        </button>
        <button
          className="button button-secondary"
          disabled={isPending || !normalizeKoreanMobileNumber(phoneNumber)}
          onClick={requestCode}
          type="button"
        >
          인증번호 다시 받기
        </button>
      </div>
    </form>
  );
}
