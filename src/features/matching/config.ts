import { z } from "zod";

export const COMPATIBILITY_WEIGHTS = {
  preferredAge: 10,
  region: 10,
  lifestyle: 15,
  contactAndAffection: 15,
  relationshipPace: 10,
  conflictResolution: 10,
  independence: 10,
  smokingAndDrinking: 5,
  sharedInterests: 5,
  desiredTraits: 10,
} as const satisfies Record<string, number>;

const totalWeight = Object.values(COMPATIBILITY_WEIGHTS).reduce(
  (sum, value) => sum + value,
  0,
);
if (totalWeight !== 100) {
  throw new Error("COMPATIBILITY_WEIGHTS_MUST_TOTAL_100");
}

const matchingConfigSchema = z.object({
  PROPOSAL_EXPIRY_HOURS: z.coerce.number().int().min(1).max(720).default(72),
  PROPOSAL_PHOTO_URL_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(30)
    .max(900)
    .default(300),
  PROPOSAL_EXTERNAL_NOTIFICATIONS_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
});

export type MatchingConfig = z.output<typeof matchingConfigSchema>;

export function parseMatchingConfig(
  values: Record<string, string | undefined>,
): MatchingConfig {
  const parsed = matchingConfigSchema.safeParse(values);
  if (!parsed.success) {
    throw new Error(
      `Invalid matching configuration: ${parsed.error.issues
        .map((issue) => issue.path.join("."))
        .join(", ")}`,
    );
  }
  return parsed.data;
}

export function getMatchingConfig(): MatchingConfig {
  return parseMatchingConfig(process.env);
}
