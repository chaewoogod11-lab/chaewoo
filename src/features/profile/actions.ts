"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import { getProductConfig } from "@/config/product";
import { recordAnalyticsEventSafely } from "@/features/analytics/repository";

import type { ProfileSectionName } from "./constants";
import {
  pauseOwnMatching,
  resumeOwnMatching,
  saveOwnProfileSection,
  submitOwnProfile,
} from "./repository";
import { profileSectionSchemas } from "./validation";

function stringValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function listValue(formData: FormData, key: string): string[] {
  return stringValue(formData, key)
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function payloadFromFormData(
  section: ProfileSectionName,
  formData: FormData,
): unknown {
  if (section === "basic") {
    return {
      nickname: stringValue(formData, "nickname"),
      heightCm: stringValue(formData, "heightCm"),
      region: stringValue(formData, "region"),
      occupationOrSchool: stringValue(formData, "occupationOrSchool"),
      field: stringValue(formData, "field"),
      smoking: stringValue(formData, "smoking"),
      drinking: stringValue(formData, "drinking"),
      religion: stringValue(formData, "religion"),
      military: stringValue(formData, "military"),
      languages: listValue(formData, "languages"),
      relationshipGoal: stringValue(formData, "relationshipGoal"),
    };
  }

  if (section === "lifestyle") {
    return Object.fromEntries(
      [
        "weekdayRoutine",
        "weekendStyle",
        "socialGroupSize",
        "drinkingEnjoyment",
        "exerciseFrequency",
        "planningStyle",
        "aloneTimeNeed",
        "sleepSchedule",
        "currentJoy",
        "idealDayOff",
      ].map((key) => [key, stringValue(formData, key)]),
    );
  }

  if (section === "personality") {
    return Object.fromEntries(
      [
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
        "friendDescription",
        "greatestStrength",
        "recurringWeakness",
        "becomingClose",
        "currentInterest",
      ].map((key) => [key, stringValue(formData, key)]),
    );
  }

  if (section === "relationship") {
    return Object.fromEntries(
      [
        "mostImportant",
        "contactFrequency",
        "meetingsPerWeek",
        "affectionNeed",
        "conflictResolution",
        "personalLifeBoundary",
        "closenessPace",
        "publicRelationship",
        "longDistance",
        "marriageView",
        "oppositeGenderFriends",
        "neverRepeat",
        "learnedFromRelationship",
      ].map((key) => [key, stringValue(formData, key)]),
    );
  }

  if (section === "preferences") {
    return {
      ...Object.fromEntries(
        [
          "minAge",
          "maxAge",
          "minHeightCm",
          "maxHeightCm",
          "workStyle",
          "smokingAllowed",
          "drinkingAllowed",
          "religionPreference",
          "longDistanceAllowed",
          "ageImportance",
          "regionImportance",
          "heightImportance",
          "workImportance",
          "smokingImportance",
          "drinkingImportance",
          "religionImportance",
          "comfortablePerson",
          "previousAttraction",
          "appearanceIdeal",
          "personalityIdeal",
          "avoidTraits",
          "mustMeet",
        ].map((key) => [key, stringValue(formData, key)]),
      ),
      regions: listValue(formData, "regions"),
      traits: listValue(formData, "traits"),
    };
  }

  return Object.fromEntries(
    [
      "introduction",
      "mainFocus",
      "memorableExperience",
      "wantToDoTogether",
      "firstMeetingTopic",
      "goodRelationship",
    ].map((key) => [key, stringValue(formData, key)]),
  );
}

const nextPath: Record<ProfileSectionName, string> = {
  basic: "/onboarding/photos",
  lifestyle: "/onboarding/personality",
  personality: "/onboarding/relationship",
  relationship: "/onboarding/preferences",
  preferences: "/onboarding/introduction",
  introduction: "/onboarding/review",
};

async function saveSection(
  section: ProfileSectionName,
  formData: FormData,
): Promise<never> {
  const session = await requireRole(["member"]);
  const parsed = profileSectionSchemas[section].safeParse(
    payloadFromFormData(section, formData),
  );

  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ?? "입력 내용을 다시 확인해주세요.";
    redirect(
      `/onboarding/${section}?error=${encodeURIComponent(message)}`,
    );
  }

  try {
    await saveOwnProfileSection(session.user.id, section, parsed.data);
    await recordAnalyticsEventSafely({
      eventName: "onboarding_step_completed",
      userId: session.user.id,
      route: `/onboarding/${section}`,
      properties: { section },
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === "PROFILE_NOT_EDITABLE" ||
        error.message === "PROFILE_NOT_SUBMITTABLE")
    ) {
      redirect("/dashboard");
    }
    throw error;
  }

  redirect(nextPath[section]);
}

export async function saveBasicAction(formData: FormData) {
  return saveSection("basic", formData);
}

export async function saveLifestyleAction(formData: FormData) {
  return saveSection("lifestyle", formData);
}

export async function savePersonalityAction(formData: FormData) {
  return saveSection("personality", formData);
}

export async function saveRelationshipAction(formData: FormData) {
  return saveSection("relationship", formData);
}

export async function savePreferencesAction(formData: FormData) {
  return saveSection("preferences", formData);
}

export async function saveIntroductionAction(formData: FormData) {
  return saveSection("introduction", formData);
}

export async function submitProfileAction() {
  const session = await requireRole(["member"]);
  try {
    await submitOwnProfile(session.user.id);
    await recordAnalyticsEventSafely({
      eventName: "profile_submitted",
      userId: session.user.id,
      route: "/onboarding/review",
      properties: {},
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith("PROFILE_INCOMPLETE")
    ) {
      redirect(
        "/onboarding/review?error=" +
          encodeURIComponent(
            `모든 항목과 사진 ${getProductConfig().profile.requiredPhotoCount}장을 확인해주세요.`,
          ),
      );
    }
    throw error;
  }
  redirect("/dashboard?submitted=1");
}

export async function pauseMatchingAction(formData: FormData) {
  const session = await requireRole(["member"]);
  const confirmation = z
    .literal("on")
    .safeParse(stringValue(formData, "confirmation"));
  if (!confirmation.success) {
    redirect("/dashboard?error=pause-confirmation");
  }
  await pauseOwnMatching(session.user.id);
  redirect("/dashboard?paused=1");
}

export async function resumeMatchingAction() {
  const session = await requireRole(["member"]);
  await resumeOwnMatching(session.user.id);
  redirect("/dashboard?resumed=1");
}
