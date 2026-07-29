"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";

import { authClient } from "@/features/auth/client";
import {
  passwordResetRequestSchema,
  passwordResetSchema,
} from "@/features/auth/validation";

export function ForgotPasswordForm() {
  const [phoneNumber, setPhoneNumber] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [resetComplete, setResetComplete] = useState(false);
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
      const { error } =
        await authClient.phoneNumber.requestPasswordReset({
          phoneNumber: parsed.data.phoneNumber,
        });

      if (error) {
        setMessage("요청을 처리하지 못했습니다. 잠시 후 다시 시도해주세요.");
        return;
      }

      setPhoneNumber(parsed.data.phoneNumber);
      setCodeSent(true);
      setMessage(
        "가입된 번호라면 인증 문자를 보냈습니다. 5분 안에 입력해주세요.",
      );
    } finally {
      setIsPending(false);
    }
  }

  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(undefined);

    const data = new FormData(event.currentTarget);
    const parsed = passwordResetSchema.safeParse({
      phoneNumber,
      code: data.get("code"),
      newPassword: data.get("newPassword"),
    });

    if (!parsed.success) {
      setMessage(
        parsed.error.issues[0]?.message ?? "입력 내용을 다시 확인해주세요.",
      );
      return;
    }

    setIsPending(true);

    try {
      const { error } = await authClient.phoneNumber.resetPassword({
        phoneNumber: parsed.data.phoneNumber,
        otp: parsed.data.code,
        newPassword: parsed.data.newPassword,
      });

      if (error) {
        setMessage(
          "인증번호가 올바르지 않거나 만료되었습니다. 새 번호를 요청해주세요.",
        );
        return;
      }

      setResetComplete(true);
      setMessage("비밀번호를 변경했습니다. 새 비밀번호로 로그인해주세요.");
    } finally {
      setIsPending(false);
    }
  }

  if (resetComplete) {
    return (
      <>
        <p className="form-message form-message-success">{message}</p>
        <div className="form-actions">
          <Link className="button button-primary" href="/login">
            로그인으로 이동
          </Link>
        </div>
      </>
    );
  }

  return (
    <form onSubmit={resetPassword}>
      <div className="field-grid">
        <label className="field field-full">
          <span>가입한 휴대전화</span>
          <input
            autoComplete="tel"
            inputMode="tel"
            onChange={(event) => setPhoneNumber(event.target.value)}
            placeholder="010-1234-5678"
            required
            value={phoneNumber}
          />
        </label>
        {codeSent ? (
          <>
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
            <label className="field field-full">
              <span>새 비밀번호</span>
              <input
                autoComplete="new-password"
                maxLength={128}
                minLength={15}
                name="newPassword"
                required
                type="password"
              />
              <small>15자 이상으로 입력해주세요.</small>
            </label>
          </>
        ) : null}
      </div>

      {message ? (
        <p
          aria-live="polite"
          className={
            codeSent
              ? "form-message form-message-success"
              : "form-message"
          }
        >
          {message}
        </p>
      ) : null}

      <div className="form-actions">
        {codeSent ? (
          <button className="button button-primary" disabled={isPending}>
            {isPending ? "변경하는 중…" : "비밀번호 변경"}
          </button>
        ) : (
          <button
            className="button button-primary"
            disabled={isPending}
            onClick={requestCode}
            type="button"
          >
            {isPending ? "요청하는 중…" : "인증번호 받기"}
          </button>
        )}
      </div>
    </form>
  );
}
