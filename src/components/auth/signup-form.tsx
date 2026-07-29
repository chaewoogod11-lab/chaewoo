"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { authClient } from "@/features/auth/client";
import { recordPublicAnalyticsAction } from "@/features/analytics/actions";
import {
  isAtLeastMinimumAge,
  registrationSchema,
} from "@/features/auth/validation";

export function SignupForm({
  minimumAge,
  activityRegions,
}: {
  minimumAge: number;
  activityRegions: readonly string[];
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string>();
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(undefined);

    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = registrationSchema.safeParse({
      name: data.get("name"),
      birthDate: data.get("birthDate"),
      gender: data.get("gender"),
      desiredGender: data.get("desiredGender"),
      phoneNumber: data.get("phoneNumber"),
      email: data.get("email"),
      password: data.get("password"),
      activityRegion: data.get("activityRegion"),
      affiliation: data.get("affiliation"),
      occupation: data.get("occupation"),
      adultConfirmed: data.get("adultConfirmed") === "on",
      termsAccepted: data.get("termsAccepted") === "on",
      privacyAccepted: data.get("privacyAccepted") === "on",
      marketingConsent: data.get("marketingConsent") === "on",
    });

    if (!parsed.success) {
      setMessage(
        parsed.error.issues[0]?.message ?? "입력 내용을 다시 확인해주세요.",
      );
      return;
    }

    if (!isAtLeastMinimumAge(parsed.data.birthDate, undefined, minimumAge)) {
      setMessage(`만 ${minimumAge}세 이상만 가입할 수 있습니다.`);
      return;
    }
    if (
      !activityRegions.some(
        (region) =>
          parsed.data.activityRegion === region ||
          parsed.data.activityRegion.startsWith(`${region} `),
      )
    ) {
      setMessage(`현재 운영 지역(${activityRegions.join(", ")})을 입력해주세요.`);
      return;
    }

    setIsPending(true);

    try {
      void recordPublicAnalyticsAction({
        eventName: "signup_started",
        placement: "signup_form",
      });
      const { error } = await authClient.signUp.email(parsed.data);

      if (error) {
        setMessage(
          error.status === 429
            ? "요청이 너무 많습니다. 잠시 후 다시 시도해주세요."
            : "가입 요청을 처리하지 못했습니다. 입력 정보를 확인해주세요.",
        );
        return;
      }

      void recordPublicAnalyticsAction({
        eventName: "signup_completed",
        placement: "signup_form",
      });
      const otpResult = await authClient.phoneNumber.sendOtp({
        phoneNumber: parsed.data.phoneNumber,
      });

      if (otpResult.error) {
        setMessage(
          "계정은 접수되었지만 인증 문자를 보내지 못했습니다. 잠시 후 인증 화면에서 다시 요청해주세요.",
        );
        return;
      }

      router.push(
        `/verify-phone?phone=${encodeURIComponent(parsed.data.phoneNumber)}`,
      );
    } finally {
      setIsPending(false);
    }
  }

  return (
    <form method="post" onSubmit={handleSubmit}>
      <div className="field-grid">
        <label className="field">
          <span>이름</span>
          <input
            autoComplete="name"
            maxLength={50}
            name="name"
            required
          />
        </label>
        <label className="field">
          <span>생년월일</span>
          <input
            autoComplete="bday"
            name="birthDate"
            required
            type="date"
          />
        </label>
        <label className="field">
          <span>성별</span>
          <select name="gender" required>
            <option value="">선택해주세요</option>
            <option value="woman">여성</option>
            <option value="man">남성</option>
            <option value="non_binary">논바이너리</option>
          </select>
        </label>
        <label className="field">
          <span>소개받고 싶은 성별</span>
          <select name="desiredGender" required>
            <option value="">선택해주세요</option>
            <option value="woman">여성</option>
            <option value="man">남성</option>
            <option value="all">성별 무관</option>
          </select>
        </label>
        <label className="field field-full">
          <span>휴대전화</span>
          <input
            autoComplete="tel"
            inputMode="tel"
            name="phoneNumber"
            placeholder="010-1234-5678"
            required
          />
          <small>가입 후 본인 소유 휴대전화 인증이 필요합니다.</small>
        </label>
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
            autoComplete="new-password"
            maxLength={128}
            minLength={15}
            name="password"
            required
            type="password"
          />
          <small>
            15자 이상으로 입력해주세요. 문장처럼 길고 기억하기 쉬운 비밀번호를
            권장합니다.
          </small>
        </label>
        <label className="field field-full">
          <span>현재 활동 지역</span>
          <input
            maxLength={100}
            name="activityRegion"
            placeholder="예: 서울 마포구"
            required
          />
          <small>현재 운영 지역: {activityRegions.join(", ")}</small>
        </label>
        <label className="field">
          <span>학교 또는 직장</span>
          <input maxLength={100} name="affiliation" />
        </label>
        <label className="field">
          <span>직업 또는 전공</span>
          <input maxLength={100} name="occupation" />
        </label>
      </div>

      <div className="consent-group">
        <label className="checkbox-field">
          <input name="adultConfirmed" required type="checkbox" />
          <span>만 {minimumAge}세 이상임을 확인합니다.</span>
        </label>
        <label className="checkbox-field">
          <input name="termsAccepted" required type="checkbox" />
          <span>
            <Link href="/terms" rel="noopener noreferrer" target="_blank">
              이용약관
            </Link>
            에 동의합니다. (필수)
          </span>
        </label>
        <label className="checkbox-field">
          <input name="privacyAccepted" required type="checkbox" />
          <span>
            <Link href="/privacy" rel="noopener noreferrer" target="_blank">
              개인정보 수집 및 이용
            </Link>
            에 동의합니다. (필수)
          </span>
        </label>
        <label className="checkbox-field">
          <input name="marketingConsent" type="checkbox" />
          <span>마케팅 정보 수신에 동의합니다. (선택)</span>
        </label>
      </div>

      {message ? (
        <p aria-live="polite" className="form-message">
          {message}
        </p>
      ) : null}

      <div className="form-actions">
        <button className="button button-primary" disabled={isPending}>
          {isPending ? "안전하게 접수하는 중…" : "가입하고 휴대전화 인증하기"}
        </button>
      </div>
    </form>
  );
}
