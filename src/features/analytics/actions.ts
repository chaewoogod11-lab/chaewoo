"use server";

import { z } from "zod";

import { recordAnalyticsEventSafely } from "./repository";

const publicEventSchema = z.object({
  eventName: z.enum([
    "landing_cta_selected",
    "signup_started",
    "signup_completed",
  ]),
  placement: z.enum(["hero", "footer", "signup_form"]),
});

export async function recordPublicAnalyticsAction(
  untrustedInput: unknown,
): Promise<void> {
  const input = publicEventSchema.parse(untrustedInput);
  await recordAnalyticsEventSafely({
    eventName: input.eventName,
    route: input.eventName === "landing_cta_selected" ? "/" : "/signup",
    properties: {
      placement: input.placement,
      method: "email_password",
    },
  });
}
