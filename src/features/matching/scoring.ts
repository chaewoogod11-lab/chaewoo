import { ageOnDate, currentDateInKorea } from "@/features/auth/validation";

import { getCompatibilityWeights } from "./config";
import { evaluatePairEligibility } from "./eligibility";
import type {
  CompatibilityResult,
  DirectionalCompatibility,
  MatchingProfile,
  PairContext,
} from "./types";

const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
const similarity = (a: number, b: number) => clamp(100 - Math.abs(a - b) * 25);

function textSimilarity(a: string, b: string): number {
  const tokensA = new Set(
    a.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((token) => token.length >= 2),
  );
  const tokensB = new Set(
    b.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((token) => token.length >= 2),
  );
  if (tokensA.size === 0 || tokensB.size === 0) return 50;
  const overlap = [...tokensA].filter((token) => tokensB.has(token)).length;
  return clamp(40 + (overlap / Math.min(tokensA.size, tokensB.size)) * 60);
}

function ageFit(
  owner: MatchingProfile,
  candidate: MatchingProfile,
  onDate: string,
): number {
  const age = ageOnDate(candidate.birthDate, onDate);
  const preferences = owner.sections.preferences;
  if (age >= preferences.minAge && age <= preferences.maxAge) return 100;
  const distance = Math.min(
    Math.abs(age - preferences.minAge),
    Math.abs(age - preferences.maxAge),
  );
  return clamp(100 - distance * 15);
}

function regionFit(owner: MatchingProfile, candidate: MatchingProfile): number {
  const candidateRegion = candidate.sections.basic.region.toLowerCase();
  return owner.sections.preferences.regions.some(
    (region) =>
      candidateRegion.includes(region.toLowerCase()) ||
      region.toLowerCase().includes(candidateRegion),
  )
    ? 100
    : owner.sections.preferences.longDistanceAllowed === "yes"
      ? 65
      : owner.sections.preferences.longDistanceAllowed === "maybe"
        ? 45
        : 0;
}

const traitSignals: Record<string, keyof MatchingProfile["sections"]["personality"]> = {
  "표현이 적극적인": "activeAffection",
  외향적인: "initiatesConversation",
  내향적인: "needsAloneTime",
  "대화가 많은": "frequentContact",
  독립적인: "needsAloneTime",
  계획적인: "valuesPlanning",
  즉흥적인: "enjoysNovelty",
  "감정적으로 성숙한": "directConflictTalk",
};

function desiredTraitFit(
  owner: MatchingProfile,
  candidate: MatchingProfile,
): number {
  const values = owner.sections.preferences.traits
    .map((trait) => {
      const matchingKey = Object.entries(traitSignals).find(([label]) =>
        trait.includes(label),
      )?.[1];
      if (!matchingKey) return null;
      const value = candidate.sections.personality[matchingKey];
      return typeof value === "number" ? value * 20 : null;
    })
    .filter((value): value is number => value !== null);
  if (values.length === 0) return 60;
  return clamp(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function directional(
  owner: MatchingProfile,
  candidate: MatchingProfile,
  onDate: string,
): DirectionalCompatibility {
  const ownerLife = owner.sections.lifestyle;
  const candidateLife = candidate.sections.lifestyle;
  const ownerRelationship = owner.sections.relationship;
  const candidateRelationship = candidate.sections.relationship;
  const factors = {
    preferredAge: ageFit(owner, candidate, onDate),
    region: regionFit(owner, candidate),
    lifestyle: clamp(
      (similarity(ownerLife.planningStyle, candidateLife.planningStyle) +
        similarity(ownerLife.drinkingEnjoyment, candidateLife.drinkingEnjoyment) +
        (ownerLife.sleepSchedule === candidateLife.sleepSchedule ? 100 : 55) +
        (ownerLife.socialGroupSize === candidateLife.socialGroupSize ? 100 : 60)) /
        4,
    ),
    contactAndAffection: clamp(
      (textSimilarity(
        ownerRelationship.contactFrequency,
        candidateRelationship.contactFrequency,
      ) +
        textSimilarity(
          ownerRelationship.affectionNeed,
          candidateRelationship.affectionNeed,
        )) /
        2,
    ),
    relationshipPace:
      ownerRelationship.closenessPace === candidateRelationship.closenessPace
        ? 100
        : 55,
    conflictResolution: textSimilarity(
      ownerRelationship.conflictResolution,
      candidateRelationship.conflictResolution,
    ),
    independence: similarity(
      owner.sections.personality.needsAloneTime,
      candidate.sections.personality.needsAloneTime,
    ),
    smokingAndDrinking: clamp(
      (owner.sections.basic.smoking === candidate.sections.basic.smoking
        ? 100
        : 45) *
        0.5 +
        similarity(ownerLife.drinkingEnjoyment, candidateLife.drinkingEnjoyment) *
          0.5,
    ),
    sharedInterests: textSimilarity(
      `${ownerLife.currentJoy} ${ownerLife.exerciseFrequency} ${owner.sections.personality.currentInterest}`,
      `${candidateLife.currentJoy} ${candidateLife.exerciseFrequency} ${candidate.sections.personality.currentInterest}`,
    ),
    desiredTraits: desiredTraitFit(owner, candidate),
  };
  const total = clamp(
    Object.entries(getCompatibilityWeights()).reduce(
      (sum, [key, weight]) =>
        sum + factors[key as keyof typeof factors] * (weight / 100),
      0,
    ),
  );
  return { total, factors };
}

export function calculateCompatibility(
  a: MatchingProfile,
  b: MatchingProfile,
  context: PairContext,
  onDate = currentDateInKorea(),
): CompatibilityResult {
  const eligibility = evaluatePairEligibility(a, b, context, onDate);
  const aToB = directional(a, b, onDate);
  const bToA = directional(b, a, onDate);
  const importantConflicts = [
    ...eligibility.reasons,
    ...(aToB.factors.contactAndAffection < 45 ||
    bToA.factors.contactAndAffection < 45
      ? ["연락·애정 표현 기대가 다를 수 있습니다."]
      : []),
    ...(aToB.factors.conflictResolution < 45 ||
    bToA.factors.conflictResolution < 45
      ? ["갈등 해결 방식의 차이를 확인해주세요."]
      : []),
  ];
  const sharedTraits = a.sections.preferences.traits.filter((trait) =>
    b.sections.preferences.traits.includes(trait),
  );

  return {
    eligible: eligibility.eligible,
    eligibilityReasons: eligibility.reasons,
    aToB,
    bToA,
    mutualMinimum: Math.min(aToB.total, bToA.total),
    importantConflicts,
    sharedTraits,
  };
}
