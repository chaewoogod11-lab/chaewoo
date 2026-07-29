import type { AppRole } from "@/features/auth/guard";
import type { ProfileSectionPayloads } from "@/features/profile/validation";

export type MatchingProfile = {
  userId: string;
  legalName: string;
  affiliation: string;
  occupation: string;
  profileId: string;
  revisionId: string;
  role: AppRole;
  accountStatus: "active" | "suspended" | "deleted";
  phoneNumberVerified: boolean;
  profileStatus:
    | "draft"
    | "submitted"
    | "under_review"
    | "changes_requested"
    | "approved"
    | "rejected"
    | "paused";
  birthDate: string;
  gender: "woman" | "man" | "non_binary";
  desiredGender: "woman" | "man" | "all";
  approvedAt: Date | null;
  hasActiveProposal: boolean;
  hasActiveSanction: boolean;
  sections: ProfileSectionPayloads;
  photoIds: string[];
};

export type PairContext = {
  blocked: boolean;
  previouslyIntroduced: boolean;
  repeatOverride: boolean;
};

export type EligibilityReason =
  | "SAME_MEMBER"
  | "ACCOUNT_INACTIVE_A"
  | "ACCOUNT_INACTIVE_B"
  | "PHONE_UNVERIFIED_A"
  | "PHONE_UNVERIFIED_B"
  | "PROFILE_NOT_APPROVED_A"
  | "PROFILE_NOT_APPROVED_B"
  | "ACTIVE_PROPOSAL_A"
  | "ACTIVE_PROPOSAL_B"
  | "ACTIVE_SANCTION_A"
  | "ACTIVE_SANCTION_B"
  | "PAIR_BLOCKED"
  | "PAIR_PREVIOUSLY_INTRODUCED"
  | "GENDER_MISMATCH_A_TO_B"
  | "GENDER_MISMATCH_B_TO_A"
  | "AGE_REQUIRED_MISMATCH_A_TO_B"
  | "AGE_REQUIRED_MISMATCH_B_TO_A"
  | "SMOKING_REQUIRED_MISMATCH_A_TO_B"
  | "SMOKING_REQUIRED_MISMATCH_B_TO_A"
  | "RELIGION_REQUIRED_MISMATCH_A_TO_B"
  | "RELIGION_REQUIRED_MISMATCH_B_TO_A"
  | "REGION_REQUIRED_MISMATCH_A_TO_B"
  | "REGION_REQUIRED_MISMATCH_B_TO_A"
  | "LONG_DISTANCE_MISMATCH"
  | "RELATIONSHIP_GOAL_MISMATCH";

export type EligibilityResult = {
  eligible: boolean;
  reasons: EligibilityReason[];
};

export type DirectionalCompatibility = {
  total: number;
  factors: {
    preferredAge: number;
    region: number;
    lifestyle: number;
    contactAndAffection: number;
    relationshipPace: number;
    conflictResolution: number;
    independence: number;
    smokingAndDrinking: number;
    sharedInterests: number;
    desiredTraits: number;
  };
};

export type CompatibilityResult = {
  eligible: boolean;
  eligibilityReasons: EligibilityReason[];
  aToB: DirectionalCompatibility;
  bToA: DirectionalCompatibility;
  mutualMinimum: number;
  importantConflicts: string[];
  sharedTraits: string[];
};
