import { ageOnDate, currentDateInKorea } from "@/features/auth/validation";

import type {
  EligibilityReason,
  EligibilityResult,
  MatchingProfile,
  PairContext,
} from "./types";

function desiredGenderMatches(
  desired: MatchingProfile["desiredGender"],
  actual: MatchingProfile["gender"],
): boolean {
  return desired === "all" || desired === actual;
}

function regionMatches(regions: string[], candidateRegion: string): boolean {
  const normalizedCandidate = candidateRegion.trim().toLowerCase();
  return regions.some((region) => {
    const normalized = region.trim().toLowerCase();
    return (
      normalizedCandidate.includes(normalized) ||
      normalized.includes(normalizedCandidate)
    );
  });
}

function smokingMatches(
  allowed: MatchingProfile["sections"]["preferences"]["smokingAllowed"],
  actual: MatchingProfile["sections"]["basic"]["smoking"],
): boolean {
  if (allowed === "any") return true;
  if (allowed === "sometimes_ok") return actual !== "regularly";
  return actual === "never";
}

function religionMatches(
  preference: string,
  actualReligion: string,
  ownReligion: string,
): boolean {
  const normalized = preference.trim().toLowerCase();
  if (
    normalized.includes("무관") ||
    normalized.includes("상관") ||
    normalized.includes("존중")
  ) {
    return true;
  }
  if (normalized.includes("같은") || normalized.includes("동일")) {
    return (
      actualReligion.trim().toLowerCase() === ownReligion.trim().toLowerCase()
    );
  }
  return normalized.includes(actualReligion.trim().toLowerCase());
}

const compatibleRelationshipGoals = {
  serious: new Set(["serious", "slow_serious", "not_casual", "marriage_minded"]),
  slow_serious: new Set([
    "serious",
    "slow_serious",
    "not_casual",
    "marriage_minded",
  ]),
  not_casual: new Set(["serious", "slow_serious", "not_casual"]),
  marriage_minded: new Set(["serious", "slow_serious", "marriage_minded"]),
} as const;

export function evaluatePairEligibility(
  a: MatchingProfile,
  b: MatchingProfile,
  context: PairContext,
  onDate = currentDateInKorea(),
): EligibilityResult {
  const reasons: EligibilityReason[] = [];

  if (a.profileId === b.profileId) reasons.push("SAME_MEMBER");
  if (a.accountStatus !== "active") reasons.push("ACCOUNT_INACTIVE_A");
  if (b.accountStatus !== "active") reasons.push("ACCOUNT_INACTIVE_B");
  if (!a.phoneNumberVerified) reasons.push("PHONE_UNVERIFIED_A");
  if (!b.phoneNumberVerified) reasons.push("PHONE_UNVERIFIED_B");
  if (a.profileStatus !== "approved") reasons.push("PROFILE_NOT_APPROVED_A");
  if (b.profileStatus !== "approved") reasons.push("PROFILE_NOT_APPROVED_B");
  if (a.hasActiveProposal) reasons.push("ACTIVE_PROPOSAL_A");
  if (b.hasActiveProposal) reasons.push("ACTIVE_PROPOSAL_B");
  if (a.hasActiveSanction) reasons.push("ACTIVE_SANCTION_A");
  if (b.hasActiveSanction) reasons.push("ACTIVE_SANCTION_B");
  if (context.blocked) reasons.push("PAIR_BLOCKED");
  if (context.previouslyIntroduced && !context.repeatOverride) {
    reasons.push("PAIR_PREVIOUSLY_INTRODUCED");
  }
  if (!desiredGenderMatches(a.desiredGender, b.gender)) {
    reasons.push("GENDER_MISMATCH_A_TO_B");
  }
  if (!desiredGenderMatches(b.desiredGender, a.gender)) {
    reasons.push("GENDER_MISMATCH_B_TO_A");
  }

  const ageA = ageOnDate(a.birthDate, onDate);
  const ageB = ageOnDate(b.birthDate, onDate);
  const preferencesA = a.sections.preferences;
  const preferencesB = b.sections.preferences;
  if (
    preferencesA.ageImportance === "must" &&
    (ageB < preferencesA.minAge || ageB > preferencesA.maxAge)
  ) {
    reasons.push("AGE_REQUIRED_MISMATCH_A_TO_B");
  }
  if (
    preferencesB.ageImportance === "must" &&
    (ageA < preferencesB.minAge || ageA > preferencesB.maxAge)
  ) {
    reasons.push("AGE_REQUIRED_MISMATCH_B_TO_A");
  }
  if (
    preferencesA.smokingImportance === "must" &&
    !smokingMatches(preferencesA.smokingAllowed, b.sections.basic.smoking)
  ) {
    reasons.push("SMOKING_REQUIRED_MISMATCH_A_TO_B");
  }
  if (
    preferencesB.smokingImportance === "must" &&
    !smokingMatches(preferencesB.smokingAllowed, a.sections.basic.smoking)
  ) {
    reasons.push("SMOKING_REQUIRED_MISMATCH_B_TO_A");
  }
  if (
    preferencesA.religionImportance === "must" &&
    !religionMatches(
      preferencesA.religionPreference,
      b.sections.basic.religion,
      a.sections.basic.religion,
    )
  ) {
    reasons.push("RELIGION_REQUIRED_MISMATCH_A_TO_B");
  }
  if (
    preferencesB.religionImportance === "must" &&
    !religionMatches(
      preferencesB.religionPreference,
      a.sections.basic.religion,
      b.sections.basic.religion,
    )
  ) {
    reasons.push("RELIGION_REQUIRED_MISMATCH_B_TO_A");
  }
  const aRegionMatch = regionMatches(preferencesA.regions, b.sections.basic.region);
  const bRegionMatch = regionMatches(preferencesB.regions, a.sections.basic.region);
  if (preferencesA.regionImportance === "must" && !aRegionMatch) {
    reasons.push("REGION_REQUIRED_MISMATCH_A_TO_B");
  }
  if (preferencesB.regionImportance === "must" && !bRegionMatch) {
    reasons.push("REGION_REQUIRED_MISMATCH_B_TO_A");
  }
  if (
    (!aRegionMatch || !bRegionMatch) &&
    (preferencesA.longDistanceAllowed === "no" ||
      preferencesB.longDistanceAllowed === "no")
  ) {
    reasons.push("LONG_DISTANCE_MISMATCH");
  }
  if (
    !compatibleRelationshipGoals[a.sections.basic.relationshipGoal].has(
      b.sections.basic.relationshipGoal,
    ) ||
    !compatibleRelationshipGoals[b.sections.basic.relationshipGoal].has(
      a.sections.basic.relationshipGoal,
    )
  ) {
    reasons.push("RELATIONSHIP_GOAL_MISMATCH");
  }

  return { eligible: reasons.length === 0, reasons };
}

export const eligibilityRuleLabels: Record<EligibilityReason, string> = {
  SAME_MEMBER: "같은 회원입니다.",
  ACCOUNT_INACTIVE_A: "기준 회원 계정이 활성 상태가 아닙니다.",
  ACCOUNT_INACTIVE_B: "후보 계정이 활성 상태가 아닙니다.",
  PHONE_UNVERIFIED_A: "기준 회원의 휴대전화 인증이 필요합니다.",
  PHONE_UNVERIFIED_B: "후보의 휴대전화 인증이 필요합니다.",
  PROFILE_NOT_APPROVED_A: "기준 회원 프로필이 승인 상태가 아닙니다.",
  PROFILE_NOT_APPROVED_B: "후보 프로필이 승인 상태가 아닙니다.",
  ACTIVE_PROPOSAL_A: "기준 회원에게 진행 중인 소개가 있습니다.",
  ACTIVE_PROPOSAL_B: "후보에게 진행 중인 소개가 있습니다.",
  ACTIVE_SANCTION_A: "기준 회원에게 활성 이용 제한이 있습니다.",
  ACTIVE_SANCTION_B: "후보에게 활성 이용 제한이 있습니다.",
  PAIR_BLOCKED: "두 회원 사이에 차단 기록이 있습니다.",
  PAIR_PREVIOUSLY_INTRODUCED: "이미 소개한 조합입니다.",
  GENDER_MISMATCH_A_TO_B: "기준 회원의 성별 선호와 맞지 않습니다.",
  GENDER_MISMATCH_B_TO_A: "후보의 성별 선호와 맞지 않습니다.",
  AGE_REQUIRED_MISMATCH_A_TO_B: "기준 회원의 필수 나이 범위와 맞지 않습니다.",
  AGE_REQUIRED_MISMATCH_B_TO_A: "후보의 필수 나이 범위와 맞지 않습니다.",
  SMOKING_REQUIRED_MISMATCH_A_TO_B: "기준 회원의 필수 흡연 조건과 충돌합니다.",
  SMOKING_REQUIRED_MISMATCH_B_TO_A: "후보의 필수 흡연 조건과 충돌합니다.",
  RELIGION_REQUIRED_MISMATCH_A_TO_B: "기준 회원의 필수 종교 조건과 충돌합니다.",
  RELIGION_REQUIRED_MISMATCH_B_TO_A: "후보의 필수 종교 조건과 충돌합니다.",
  REGION_REQUIRED_MISMATCH_A_TO_B: "기준 회원의 필수 지역 조건과 맞지 않습니다.",
  REGION_REQUIRED_MISMATCH_B_TO_A: "후보의 필수 지역 조건과 맞지 않습니다.",
  LONG_DISTANCE_MISMATCH: "장거리 가능 조건과 충돌합니다.",
  RELATIONSHIP_GOAL_MISMATCH: "두 회원의 관계 목적이 크게 다릅니다.",
};
