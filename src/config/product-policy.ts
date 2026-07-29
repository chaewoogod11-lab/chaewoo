export const RELATIONSHIP_GOAL_KEYS = [
  "serious",
  "slow_serious",
  "not_casual",
  "marriage_minded",
] as const;

export type RelationshipGoal = (typeof RELATIONSHIP_GOAL_KEYS)[number];

export const RELATIONSHIP_GOAL_LABELS: Readonly<
  Record<RelationshipGoal, string>
> = {
  serious: "진지한 연애를 하고 싶어요",
  slow_serious: "좋은 사람을 천천히 알아가고 싶어요",
  not_casual: "명확하지 않지만 가벼운 만남은 원하지 않아요",
  marriage_minded: "결혼까지 생각할 수 있는 관계를 찾고 있어요",
};

export const HARD_MATCHING_RULES = [
  "active_account",
  "verified_phone",
  "approved_profile",
  "active_matching",
  "no_active_sanction",
  "one_active_proposal",
  "pair_not_blocked",
  "no_repeat_without_admin_override",
  "mutual_gender",
  "mutual_required_age",
  "mutual_required_smoking",
  "mutual_required_religion",
  "mutual_required_region",
  "mutual_long_distance",
  "compatible_relationship_goal",
] as const;

export const RELATIONSHIP_GOAL_COMPATIBILITY: Readonly<
  Record<RelationshipGoal, readonly RelationshipGoal[]>
> = {
  serious: ["serious", "slow_serious", "not_casual", "marriage_minded"],
  slow_serious: [
    "serious",
    "slow_serious",
    "not_casual",
    "marriage_minded",
  ],
  not_casual: ["serious", "slow_serious", "not_casual"],
  marriage_minded: ["serious", "slow_serious", "marriage_minded"],
};

export const BASE_SOFT_WEIGHTS = {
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
} as const;

export type SoftWeightKey = keyof typeof BASE_SOFT_WEIGHTS;

export function buildSoftWeights(
  sharedInterests: number,
): Readonly<Record<SoftWeightKey, number>> {
  const weights: Record<SoftWeightKey, number> = {
    ...BASE_SOFT_WEIGHTS,
    sharedInterests,
    desiredTraits:
      BASE_SOFT_WEIGHTS.desiredTraits +
      BASE_SOFT_WEIGHTS.sharedInterests -
      sharedInterests,
  };
  const total = Object.values(weights).reduce(
    (sum, weight) => sum + weight,
    0,
  );
  if (total !== 100 || Object.values(weights).some((weight) => weight < 0)) {
    throw new Error("Invalid product configuration: matching weights");
  }
  return weights;
}

export const SNAPSHOT_FIELDS = [
  "displayName",
  "age",
  "activityRegion",
  "occupationDisplay",
  "religion",
  "heightCm",
  "military",
  "introduction",
  "lifestyleHighlights",
  "relationshipHighlights",
  "interestHighlights",
] as const;
