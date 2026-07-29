import { isAtLeastMinimumAge } from "@/features/auth/validation";

import {
  PROFILE_SECTIONS,
  REQUIRED_PROFILE_PHOTOS,
  type ProfileSectionName,
} from "./constants";
import { profileSectionSchemas } from "./validation";

export type SubmissionSnapshot = {
  birthDate: string;
  sectionPayloads: Partial<Record<ProfileSectionName, unknown>>;
  photoCount: number;
};

export type SubmissionReadiness =
  | { ready: true }
  | {
      ready: false;
      reasons: Array<
        | "UNDERAGE"
        | "MISSING_PHOTOS"
        | `MISSING_SECTION:${ProfileSectionName}`
        | `INVALID_SECTION:${ProfileSectionName}`
      >;
    };

export function validateSubmissionReadiness(
  snapshot: SubmissionSnapshot,
  onDate?: string,
): SubmissionReadiness {
  const reasons: Exclude<SubmissionReadiness, { ready: true }>["reasons"] = [];

  if (!isAtLeastMinimumAge(snapshot.birthDate, onDate)) {
    reasons.push("UNDERAGE");
  }

  if (snapshot.photoCount !== REQUIRED_PROFILE_PHOTOS) {
    reasons.push("MISSING_PHOTOS");
  }

  for (const section of PROFILE_SECTIONS) {
    const payload = snapshot.sectionPayloads[section];
    if (!payload) {
      reasons.push(`MISSING_SECTION:${section}`);
      continue;
    }

    if (!profileSectionSchemas[section].safeParse(payload).success) {
      reasons.push(`INVALID_SECTION:${section}`);
    }
  }

  return reasons.length === 0 ? { ready: true } : { ready: false, reasons };
}
