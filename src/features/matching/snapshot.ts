import type { LimitedIntroductionSnapshot } from "@/db/schema";

import type { MatchingProfile } from "./types";
import { containsContactInformation } from "./validation";

function generalRegion(value: string): string {
  return value.trim().split(/\s+/)[0] ?? value.trim();
}

function assertSnapshotSafe(snapshot: LimitedIntroductionSnapshot): void {
  const serialized = JSON.stringify(snapshot);
  if (containsContactInformation(serialized)) {
    throw new Error("SNAPSHOT_CONTACT_INFORMATION_FORBIDDEN");
  }
}

export function buildLimitedSnapshot(
  subject: MatchingProfile,
  age: number,
  disclosure: {
    occupation?: boolean;
    religion?: boolean;
    height?: boolean;
    military?: boolean;
  } = { occupation: true },
): LimitedIntroductionSnapshot {
  const { basic, lifestyle, personality, relationship, introduction } =
    subject.sections;
  const snapshot: LimitedIntroductionSnapshot = {
    displayName: basic.nickname,
    age,
    activityRegion: generalRegion(basic.region),
    ...(disclosure.occupation
      ? {
          occupationDisplay: `${basic.occupationOrSchool} · ${basic.field}`,
        }
      : {}),
    ...(disclosure.religion ? { religion: basic.religion } : {}),
    ...(disclosure.height ? { heightCm: basic.heightCm } : {}),
    ...(disclosure.military ? { military: basic.military } : {}),
    introduction: introduction.introduction,
    lifestyleHighlights: [
      lifestyle.weekendStyle,
      lifestyle.exerciseFrequency,
      lifestyle.currentJoy,
    ],
    relationshipHighlights: [
      relationship.mostImportant,
      relationship.contactFrequency,
      relationship.conflictResolution,
      introduction.goodRelationship,
    ],
    interestHighlights: [
      personality.currentInterest,
      introduction.wantToDoTogether,
    ],
  };
  assertSnapshotSafe(snapshot);
  return structuredClone(snapshot);
}

export function maskLegalName(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 1) return "회원";
  return `${trimmed[0]}${"○".repeat(Math.max(1, trimmed.length - 1))}`;
}
