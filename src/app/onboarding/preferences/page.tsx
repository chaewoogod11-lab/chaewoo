import type { Metadata } from "next";

import {
  OnboardingStep,
  SelectField,
  StepActions,
  TextAreaField,
  TextField,
} from "@/components/profile/onboarding-ui";
import { requireRole } from "@/features/auth/guard";
import { savePreferencesAction } from "@/features/profile/actions";
import { getOwnSectionPayload } from "@/features/profile/repository";

export const metadata: Metadata = { title: "선호 조건" };

const importance = [["must", "반드시 충족"], ["prefer", "가능하면 충족"], ["not_important", "크게 중요하지 않음"]] as const;

export default async function PreferencesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await requireRole(["member"]);
  const initial = await getOwnSectionPayload(session.user.id, "preferences");
  const { error } = await searchParams;
  return (
    <OnboardingStep description="선호는 다른 일반 회원에게 공개되지 않으며 소개 검토에만 사용됩니다." error={error} step={6} title="어떤 사람에게 끌리나요?">
      <form action={savePreferencesAction} className="step-card">
        <div className="field-grid">
          <TextField initial={initial.minAge} label="선호 최소 나이" max={80} min={19} name="minAge" type="number" />
          <TextField initial={initial.maxAge} label="선호 최대 나이" max={80} min={19} name="maxAge" type="number" />
          <TextField help="쉼표로 구분해주세요." initial={Array.isArray(initial.regions) ? initial.regions.join(", ") : ""} label="선호 지역" name="regions" />
          <SelectField initial={initial.ageImportance} label="나이 중요도" name="ageImportance" options={importance} />
          <TextField initial={initial.minHeightCm} label="선호 최소 키(cm)" max={230} min={120} name="minHeightCm" type="number" />
          <TextField initial={initial.maxHeightCm} label="선호 최대 키(cm)" max={230} min={120} name="maxHeightCm" type="number" />
          <SelectField initial={initial.heightImportance} label="키 중요도" name="heightImportance" options={importance} />
          <SelectField initial={initial.regionImportance} label="지역 중요도" name="regionImportance" options={importance} />
          <SelectField initial={initial.workStyle} label="학생·직장인 선호" name="workStyle" options={[["any", "무관"], ["student", "학생"], ["employed", "직장인"]]} />
          <SelectField initial={initial.workImportance} label="직업 상태 중요도" name="workImportance" options={importance} />
          <SelectField initial={initial.smokingAllowed} label="흡연 허용 범위" name="smokingAllowed" options={[["never_only", "비흡연만"], ["sometimes_ok", "가끔은 가능"], ["any", "무관"]]} />
          <SelectField initial={initial.smokingImportance} label="흡연 중요도" name="smokingImportance" options={importance} />
          <SelectField initial={initial.drinkingAllowed} label="음주 허용 범위" name="drinkingAllowed" options={[["rare_only", "거의 마시지 않는 사람"], ["weekly_ok", "주 1회까지"], ["any", "무관"]]} />
          <SelectField initial={initial.drinkingImportance} label="음주 중요도" name="drinkingImportance" options={importance} />
          <TextField initial={initial.religionPreference} label="종교 관련 선호" name="religionPreference" />
          <SelectField initial={initial.religionImportance} label="종교 중요도" name="religionImportance" options={importance} />
          <SelectField initial={initial.longDistanceAllowed} label="장거리 가능 여부" name="longDistanceAllowed" options={[["no", "어려워요"], ["maybe", "조건에 따라 가능"], ["yes", "가능"]]} />
          <TextField help="쉼표로 구분해주세요. 예: 차분함, 독립적, 유머" initial={Array.isArray(initial.traits) ? initial.traits.join(", ") : ""} label="선호 성향" name="traits" />
          <TextAreaField initial={initial.comfortablePerson} label="어떤 사람과 있을 때 가장 편안한가요?" name="comfortablePerson" />
          <TextAreaField initial={initial.previousAttraction} label="이전에 어떤 유형의 사람에게 끌렸나요?" name="previousAttraction" />
          <TextAreaField initial={initial.appearanceIdeal} label="외적인 이상형" name="appearanceIdeal" />
          <TextAreaField initial={initial.personalityIdeal} label="성격적인 이상형" name="personalityIdeal" />
          <TextAreaField initial={initial.avoidTraits} label="꼭 피하고 싶은 성향이나 생활 방식" name="avoidTraits" />
          <TextAreaField initial={initial.mustMeet} label="이런 사람이라면 꼭 만나보고 싶은 모습" name="mustMeet" />
        </div>
        <StepActions back="/onboarding/relationship" />
      </form>
    </OnboardingStep>
  );
}
