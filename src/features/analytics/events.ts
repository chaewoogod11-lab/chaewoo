import { z } from "zod";

export const analyticsEventNames = [
  "landing_cta_selected",
  "signup_started",
  "signup_completed",
  "onboarding_step_completed",
  "profile_submitted",
  "profile_approved",
  "introduction_viewed",
  "introduction_accepted",
  "introduction_declined",
  "contact_consent_completed",
  "payment_initiated",
  "own_payment_verified",
  "connection_completed",
  "feedback_submitted",
] as const;

export type AnalyticsEventName = (typeof analyticsEventNames)[number];

const allowedPropertyKeys = new Set([
  "placement",
  "method",
  "section",
  "proposalId",
  "connectionId",
  "checkpoint",
  "provider",
  "role",
]);

const forbiddenKeyPattern =
  /(phone|email|name|answer|photo|evidence|description|message|token|secret|password|cookie|address)/i;
const forbiddenValuePattern =
  /(?:\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b|@[A-Z0-9.-]+\.[A-Z]{2,}|https?:\/\/)/i;

const scalarSchema = z.union([
  z.string().max(120),
  z.number().finite(),
  z.boolean(),
  z.null(),
]);

export const analyticsEventInputSchema = z
  .object({
    eventName: z.enum(analyticsEventNames),
    userId: z.string().uuid().optional(),
    route: z.string().trim().startsWith("/").max(240).optional(),
    properties: z.record(z.string(), scalarSchema).default({}),
  })
  .superRefine((value, context) => {
    for (const [key, property] of Object.entries(value.properties)) {
      if (!allowedPropertyKeys.has(key) || forbiddenKeyPattern.test(key)) {
        context.addIssue({
          code: "custom",
          path: ["properties", key],
          message: "허용되지 않은 분석 속성입니다.",
        });
      }
      if (
        typeof property === "string" &&
        forbiddenValuePattern.test(property)
      ) {
        context.addIssue({
          code: "custom",
          path: ["properties", key],
          message: "민감한 값은 분석 이벤트에 저장할 수 없습니다.",
        });
      }
    }
  });

export type AnalyticsEventInput = z.input<typeof analyticsEventInputSchema>;
