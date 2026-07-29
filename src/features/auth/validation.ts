import { parsePhoneNumberFromString } from "libphonenumber-js";
import { z } from "zod";

import {
  MAXIMUM_PASSWORD_LENGTH,
  MINIMUM_MEMBER_AGE,
  MINIMUM_PASSWORD_LENGTH,
  OTP_LENGTH,
} from "@/config/constants";

export const genderSchema = z.enum(["woman", "man", "non_binary"]);
export const desiredGenderSchema = z.enum(["woman", "man", "all"]);

export function normalizeKoreanMobileNumber(value: string): string | null {
  const parsed = parsePhoneNumberFromString(value.trim(), "KR");

  if (
    !parsed ||
    !parsed.isValid() ||
    parsed.country !== "KR" ||
    !parsed.nationalNumber.startsWith("10") ||
    parsed.nationalNumber.length !== 10
  ) {
    return null;
  }

  return parsed.number;
}

export function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const candidate = new Date(Date.UTC(year!, month! - 1, day));

  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month! - 1 &&
    candidate.getUTCDate() === day
  );
}

export function ageOnDate(birthDate: string, onDate: string): number {
  if (!isValidDateOnly(birthDate) || !isValidDateOnly(onDate)) {
    throw new Error("ageOnDate requires ISO date-only values");
  }

  const [birthYear, birthMonth, birthDay] = birthDate.split("-").map(Number);
  const [year, month, day] = onDate.split("-").map(Number);
  const birthdayHasPassed =
    month! > birthMonth! ||
    (month === birthMonth && day! >= birthDay!);

  return year! - birthYear! - (birthdayHasPassed ? 0 : 1);
}

export function currentDateInKorea(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return `${byType.year}-${byType.month}-${byType.day}`;
}

export function isAtLeastMinimumAge(
  birthDate: string,
  onDate = currentDateInKorea(),
  minimumAge = MINIMUM_MEMBER_AGE,
): boolean {
  return (
    isValidDateOnly(birthDate) &&
    ageOnDate(birthDate, onDate) >= minimumAge
  );
}

const koreanMobileSchema = z
  .string()
  .trim()
  .min(1, "휴대전화 번호를 입력해주세요.")
  .superRefine((value, context) => {
    if (!normalizeKoreanMobileNumber(value)) {
      context.addIssue({
        code: "custom",
        message: "올바른 국내 휴대전화 번호를 입력해주세요.",
      });
    }
  })
  .transform((value) => normalizeKoreanMobileNumber(value)!);

const birthDateSchema = z
  .string()
  .refine(isValidDateOnly, "올바른 생년월일을 입력해주세요.")
  .refine(
    (value) => isAtLeastMinimumAge(value),
    `만 ${MINIMUM_MEMBER_AGE}세 이상만 가입할 수 있습니다.`,
  )
  .refine(
    (value) => ageOnDate(value, currentDateInKorea()) <= 120,
    "올바른 생년월일을 입력해주세요.",
  );

export const passwordSchema = z
  .string()
  .min(
    MINIMUM_PASSWORD_LENGTH,
    `비밀번호는 ${MINIMUM_PASSWORD_LENGTH}자 이상이어야 합니다.`,
  )
  .max(
    MAXIMUM_PASSWORD_LENGTH,
    `비밀번호는 ${MAXIMUM_PASSWORD_LENGTH}자 이하여야 합니다.`,
  );

export const registrationSchema = z.object({
  name: z.string().trim().min(2).max(50),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: passwordSchema,
  phoneNumber: koreanMobileSchema,
  birthDate: birthDateSchema,
  gender: genderSchema,
  desiredGender: desiredGenderSchema,
  activityRegion: z.string().trim().min(2).max(100),
  affiliation: z.string().trim().max(100),
  occupation: z.string().trim().max(100),
  adultConfirmed: z.literal(true),
  termsAccepted: z.literal(true),
  privacyAccepted: z.literal(true),
  marketingConsent: z.boolean(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: passwordSchema,
  rememberMe: z.boolean(),
});

export const otpSchema = z.object({
  phoneNumber: koreanMobileSchema,
  code: z.string().regex(new RegExp(`^\\d{${OTP_LENGTH}}$`)),
});

export const passwordResetRequestSchema = z.object({
  phoneNumber: koreanMobileSchema,
});

export const passwordResetSchema = otpSchema.extend({
  newPassword: passwordSchema,
});

export type RegistrationInput = z.input<typeof registrationSchema>;
export type ValidRegistration = z.output<typeof registrationSchema>;
