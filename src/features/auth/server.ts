import "server-only";

import { after } from "next/server";
import { eq } from "drizzle-orm";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { phoneNumber } from "better-auth/plugins";

import {
  OTP_ALLOWED_ATTEMPTS,
  OTP_EXPIRES_IN_SECONDS,
  OTP_LENGTH,
  PRIVACY_VERSION,
  SESSION_EXPIRES_IN_SECONDS,
  SESSION_UPDATE_AGE_SECONDS,
  TERMS_VERSION,
} from "@/config/constants";
import { getServerEnv } from "@/config/env";
import { getProductConfig } from "@/config/product";
import { db } from "@/db/client";
import * as schema from "@/db/schema";
import { user as userTable } from "@/db/schema";
import { sendOtpSms } from "@/features/auth/sms";
import {
  currentDateInKorea,
  isAtLeastMinimumAge,
  normalizeKoreanMobileNumber,
  registrationSchema,
} from "@/features/auth/validation";

const env = getServerEnv();

function invalidRegistration(message = "가입 정보를 다시 확인해주세요."): never {
  throw new APIError("BAD_REQUEST", { message });
}

export const auth = betterAuth({
  appName: "Matchmaking MVP",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: env.trustedOrigins,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: false,
    minPasswordLength: 15,
    maxPasswordLength: 128,
  },
  session: {
    expiresIn: SESSION_EXPIRES_IN_SECONDS,
    updateAge: SESSION_UPDATE_AGE_SECONDS,
    cookieCache: {
      enabled: false,
    },
  },
  user: {
    additionalFields: {
      birthDate: {
        type: "string",
        required: true,
        input: true,
        returned: false,
      },
      gender: {
        type: ["woman", "man", "non_binary"],
        required: true,
        input: true,
        returned: false,
      },
      desiredGender: {
        type: ["woman", "man", "all"],
        required: true,
        input: true,
        returned: false,
      },
      activityRegion: {
        type: "string",
        required: true,
        input: true,
        returned: false,
      },
      affiliation: {
        type: "string",
        required: true,
        input: true,
        returned: false,
      },
      occupation: {
        type: "string",
        required: true,
        input: true,
        returned: false,
      },
      adultConfirmed: {
        type: "boolean",
        required: true,
        input: true,
        returned: false,
      },
      adultConfirmedAt: {
        type: "date",
        required: false,
        input: false,
        returned: false,
      },
      termsAccepted: {
        type: "boolean",
        required: true,
        input: true,
        returned: false,
      },
      termsAcceptedAt: {
        type: "date",
        required: false,
        input: false,
        returned: false,
      },
      termsVersion: {
        type: "string",
        required: false,
        input: false,
        returned: false,
      },
      privacyAccepted: {
        type: "boolean",
        required: true,
        input: true,
        returned: false,
      },
      privacyAcceptedAt: {
        type: "date",
        required: false,
        input: false,
        returned: false,
      },
      privacyVersion: {
        type: "string",
        required: false,
        input: false,
        returned: false,
      },
      marketingConsent: {
        type: "boolean",
        required: true,
        defaultValue: false,
        input: true,
        returned: false,
      },
      role: {
        type: ["member", "operator", "admin"],
        required: true,
        defaultValue: "member",
        input: false,
      },
      accountStatus: {
        type: ["active", "suspended", "deleted"],
        required: true,
        defaultValue: "active",
        input: false,
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (context) => {
      if (context.path !== "/sign-up/email") {
        return;
      }

      const parsed = registrationSchema.safeParse(context.body);
      if (!parsed.success) {
        invalidRegistration(parsed.error.issues[0]?.message);
      }
      const profileConfig = getProductConfig().profile;
      const minimumAge = profileConfig.minimumMemberAge;
      if (
        !isAtLeastMinimumAge(
          parsed.data.birthDate,
          currentDateInKorea(),
          minimumAge,
        )
      ) {
        invalidRegistration(`만 ${minimumAge}세 이상만 가입할 수 있습니다.`);
      }
      if (
        !profileConfig.activityRegions.some(
          (region) =>
            parsed.data.activityRegion === region ||
            parsed.data.activityRegion.startsWith(`${region} `),
        )
      ) {
        invalidRegistration("현재 운영 지역을 선택해주세요.");
      }

      return {
        context: {
          ...context,
          body: {
            ...context.body,
            ...parsed.data,
          },
        },
      };
    }),
  },
  databaseHooks: {
    user: {
      create: {
        before: async (newUser) => {
          const phoneNumber = normalizeKoreanMobileNumber(
            String(newUser.phoneNumber ?? ""),
          );

          if (!phoneNumber) {
            invalidRegistration("올바른 국내 휴대전화 번호가 필요합니다.");
          }

          const acceptedAt = new Date();

          return {
            data: {
              ...newUser,
              name: newUser.name.trim(),
              email: newUser.email.trim().toLowerCase(),
              phoneNumber,
              adultConfirmedAt: acceptedAt,
              termsAcceptedAt: acceptedAt,
              termsVersion: TERMS_VERSION,
              privacyAcceptedAt: acceptedAt,
              privacyVersion: PRIVACY_VERSION,
              role: "member",
              accountStatus: "active",
            },
          };
        },
      },
    },
    session: {
      create: {
        before: async (newSession) => {
          const [member] = await db
            .select({
              accountStatus: userTable.accountStatus,
              phoneNumberVerified: userTable.phoneNumberVerified,
            })
            .from(userTable)
            .where(eq(userTable.id, newSession.userId))
            .limit(1);

          if (
            !member ||
            !member.phoneNumberVerified ||
            member.accountStatus !== "active"
          ) {
            throw new APIError("FORBIDDEN", {
              message: "휴대전화 인증을 완료해야 로그인할 수 있습니다.",
            });
          }

          return { data: newSession };
        },
      },
    },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    modelName: "rateLimit",
    window: 60,
    max: 60,
    customRules: {
      "/sign-up/email": { window: 60 * 60, max: 5 },
      "/sign-in/email": { window: 15 * 60, max: 10 },
      "/phone-number/send-otp": { window: 10 * 60, max: 3 },
      "/phone-number/verify": { window: 10 * 60, max: 6 },
      "/phone-number/request-password-reset": {
        window: 60 * 60,
        max: 3,
      },
      "/phone-number/reset-password": { window: 15 * 60, max: 5 },
    },
  },
  advanced: {
    useSecureCookies: env.NODE_ENV === "production",
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      secure: env.NODE_ENV === "production",
    },
    backgroundTasks: {
      handler(task) {
        after(async () => {
          await task;
        });
      },
    },
    ...(env.AUTH_IP_HEADER
      ? {
          ipAddress: {
            ipAddressHeaders: [env.AUTH_IP_HEADER],
          },
        }
      : {}),
  },
  plugins: [
    phoneNumber({
      otpLength: OTP_LENGTH,
      expiresIn: OTP_EXPIRES_IN_SECONDS,
      allowedAttempts: OTP_ALLOWED_ATTEMPTS,
      requireVerification: true,
      phoneNumberValidator: (phone) =>
        normalizeKoreanMobileNumber(phone) !== null,
      sendOTP({ phoneNumber: phone, code }, context) {
        const delivery = sendOtpSms({
          phoneNumber: phone,
          code,
          purpose: "phone-verification",
        });

        if (!context) {
          return delivery;
        }

        context.context.runInBackground(delivery);
      },
      sendPasswordResetOTP({ phoneNumber: phone, code }, context) {
        const delivery = sendOtpSms({
          phoneNumber: phone,
          code,
          purpose: "password-reset",
        });

        if (!context) {
          return delivery;
        }

        context.context.runInBackground(delivery);
      },
    }),
  ],
});
