export const PROFILE_SECTIONS = [
  "basic",
  "lifestyle",
  "personality",
  "relationship",
  "preferences",
  "introduction",
] as const;

export type ProfileSectionName = (typeof PROFILE_SECTIONS)[number];

export const ONBOARDING_STEPS = [
  { slug: "basic", label: "기본 프로필" },
  { slug: "photos", label: "사진" },
  { slug: "lifestyle", label: "나의 일상" },
  { slug: "personality", label: "나의 성향" },
  { slug: "relationship", label: "연애관" },
  { slug: "preferences", label: "만나고 싶은 사람" },
  { slug: "introduction", label: "소개문" },
] as const;

export const PROFILE_STATUSES = [
  "draft",
  "submitted",
  "under_review",
  "changes_requested",
  "approved",
  "rejected",
  "paused",
] as const;

export type ProfileStatus = (typeof PROFILE_STATUSES)[number];

export const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024;
export const REQUIRED_PROFILE_PHOTOS = 3;
