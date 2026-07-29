import { z } from "zod";

const requiredShortText = (label: string, max = 120) =>
  z.string().trim().min(1, `${label}을(를) 입력해주세요.`).max(max);

const requiredLongText = (label: string, min = 20, max = 1000) =>
  z
    .string()
    .trim()
    .min(min, `${label}은(는) ${min}자 이상 작성해주세요.`)
    .max(max);

const scale = z.coerce.number().int().min(1).max(5);

export const basicProfileSchema = z.object({
  nickname: z.string().trim().min(2).max(20),
  heightCm: z.coerce.number().int().min(120).max(230),
  region: requiredShortText("활동 지역"),
  occupationOrSchool: requiredShortText("직업 또는 학교"),
  field: requiredShortText("전공 또는 업무 분야"),
  smoking: z.enum(["never", "sometimes", "regularly"]),
  drinking: z.enum(["never", "monthly", "weekly_1", "weekly_2_plus"]),
  religion: requiredShortText("종교"),
  military: z.enum([
    "not_applicable",
    "completed",
    "exempt",
    "serving",
    "prefer_not_to_say",
  ]),
  languages: z.array(z.string().trim().min(1).max(40)).min(1).max(5),
  relationshipGoal: z.enum([
    "serious",
    "slow_serious",
    "not_casual",
    "marriage_minded",
  ]),
});

export const lifestyleSchema = z.object({
  weekdayRoutine: requiredLongText("평일 일상"),
  weekendStyle: requiredLongText("주말 생활"),
  socialGroupSize: z.enum(["small", "mixed", "large"]),
  drinkingEnjoyment: scale,
  exerciseFrequency: requiredShortText("운동 또는 취미 빈도"),
  planningStyle: scale,
  aloneTimeNeed: scale,
  sleepSchedule: z.enum(["early", "flexible", "late"]),
  currentJoy: requiredLongText("최근 즐겁게 하는 일"),
  idealDayOff: requiredLongText("이상적인 쉬는 날"),
});

const personalityScaleKeys = [
  "initiatesConversation",
  "verbalEmotion",
  "directConflictTalk",
  "logicInDecisions",
  "noticesMood",
  "valuesPlanning",
  "enjoysNovelty",
  "frequentContact",
  "activeAffection",
  "needsAloneTime",
  "caresAboutEvaluation",
  "needsConflictPause",
] as const;

const personalityScales = Object.fromEntries(
  personalityScaleKeys.map((key) => [key, scale]),
) as Record<(typeof personalityScaleKeys)[number], typeof scale>;

export const personalitySchema = z.object({
  ...personalityScales,
  friendDescription: requiredLongText("친구의 설명"),
  greatestStrength: requiredLongText("가장 큰 장점"),
  recurringWeakness: requiredLongText("반복되는 단점"),
  becomingClose: requiredLongText("친해질 때의 모습"),
  currentInterest: requiredLongText("요즘의 관심사"),
});

export const relationshipSchema = z.object({
  mostImportant: requiredLongText("연애에서 중요한 것"),
  contactFrequency: requiredShortText("편한 연락 빈도"),
  meetingsPerWeek: z.coerce.number().int().min(0).max(7),
  affectionNeed: requiredShortText("애정 표현"),
  conflictResolution: requiredLongText("갈등 해결 방식"),
  personalLifeBoundary: requiredLongText("개인 생활의 경계"),
  closenessPace: z.enum(["slow", "balanced", "fast"]),
  publicRelationship: z.enum(["private", "flexible", "public"]),
  longDistance: z.enum(["no", "maybe", "yes"]),
  marriageView: requiredLongText("결혼에 대한 생각"),
  oppositeGenderFriends: requiredLongText("이성 친구 기준"),
  neverRepeat: requiredLongText("반복하고 싶지 않은 경험"),
  learnedFromRelationship: requiredLongText("이전 관계에서 배운 점"),
});

const importanceSchema = z.enum(["must", "prefer", "not_important"]);

export const preferencesSchema = z
  .object({
    minAge: z.coerce.number().int().min(19).max(80),
    maxAge: z.coerce.number().int().min(19).max(80),
    regions: z.array(z.string().trim().min(1).max(60)).min(1).max(10),
    minHeightCm: z.coerce.number().int().min(120).max(230),
    maxHeightCm: z.coerce.number().int().min(120).max(230),
    workStyle: z.enum(["any", "student", "employed"]),
    smokingAllowed: z.enum(["never_only", "sometimes_ok", "any"]),
    drinkingAllowed: z.enum(["rare_only", "weekly_ok", "any"]),
    religionPreference: requiredShortText("종교 선호"),
    longDistanceAllowed: z.enum(["no", "maybe", "yes"]),
    ageImportance: importanceSchema,
    regionImportance: importanceSchema,
    heightImportance: importanceSchema,
    workImportance: importanceSchema,
    smokingImportance: importanceSchema,
    drinkingImportance: importanceSchema,
    religionImportance: importanceSchema,
    traits: z.array(z.string().trim().min(1).max(60)).min(1).max(12),
    comfortablePerson: requiredLongText("편안한 사람"),
    previousAttraction: requiredLongText("끌렸던 유형"),
    appearanceIdeal: requiredLongText("외적인 이상형"),
    personalityIdeal: requiredLongText("성격적인 이상형"),
    avoidTraits: requiredLongText("피하고 싶은 성향"),
    mustMeet: requiredLongText("꼭 만나보고 싶은 모습"),
  })
  .superRefine((value, context) => {
    if (value.minAge > value.maxAge) {
      context.addIssue({
        code: "custom",
        path: ["maxAge"],
        message: "최대 나이는 최소 나이보다 크거나 같아야 합니다.",
      });
    }
    if (value.minHeightCm > value.maxHeightCm) {
      context.addIssue({
        code: "custom",
        path: ["maxHeightCm"],
        message: "최대 키는 최소 키보다 크거나 같아야 합니다.",
      });
    }
  });

export const introductionSchema = z.object({
  introduction: requiredLongText("소개문", 80, 1000),
  mainFocus: requiredLongText("요즘 가장 많은 시간을 쓰는 일"),
  memorableExperience: requiredLongText("최근 기억에 남은 경험"),
  wantToDoTogether: requiredLongText("함께 해보고 싶은 일"),
  firstMeetingTopic: requiredLongText("첫 만남에서 나누고 싶은 이야기"),
  goodRelationship: requiredLongText("좋은 연애"),
});

export const profileSectionSchemas = {
  basic: basicProfileSchema,
  lifestyle: lifestyleSchema,
  personality: personalitySchema,
  relationship: relationshipSchema,
  preferences: preferencesSchema,
  introduction: introductionSchema,
} as const;

export const reviewDecisionSchema = z
  .object({
    profileId: z.string().uuid(),
    decision: z.enum([
      "under_review",
      "approved",
      "changes_requested",
      "rejected",
    ]),
    memberMessage: z.string().trim().max(2000),
    internalReason: z.string().trim().max(2000),
  })
  .superRefine((value, context) => {
    if (
      (value.decision === "changes_requested" ||
        value.decision === "rejected") &&
      value.memberMessage.length < 10
    ) {
      context.addIssue({
        code: "custom",
        path: ["memberMessage"],
        message: "회원에게 전달할 사유를 10자 이상 작성해주세요.",
      });
    }
  });

export const adminNoteSchema = z.object({
  profileId: z.string().uuid(),
  body: z.string().trim().min(1).max(2000),
});

export const matchingPauseSchema = z.object({
  profileId: z.string().uuid(),
  reason: z.string().trim().min(1).max(500),
});

export type ProfileSectionPayloads = {
  basic: z.output<typeof basicProfileSchema>;
  lifestyle: z.output<typeof lifestyleSchema>;
  personality: z.output<typeof personalitySchema>;
  relationship: z.output<typeof relationshipSchema>;
  preferences: z.output<typeof preferencesSchema>;
  introduction: z.output<typeof introductionSchema>;
};
