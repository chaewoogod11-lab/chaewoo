import type { Metadata } from "next";

import {
  OnboardingStep,
  SelectField,
  StepActions,
  TextAreaField,
  TextField,
} from "@/components/profile/onboarding-ui";
import { requireRole } from "@/features/auth/guard";
import { saveRelationshipAction } from "@/features/profile/actions";
import { getOwnSectionPayload } from "@/features/profile/repository";

export const metadata: Metadata = { title: "연애관" };

export default async function RelationshipPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await requireRole(["member"]);
  const initial = await getOwnSectionPayload(session.user.id, "relationship");
  const { error } = await searchParams;
  return (
    <OnboardingStep description="과도하게 민감한 사생활은 묻지 않습니다. 앞으로 원하는 관계에 집중해주세요." error={error} step={5} title="어떤 관계를 원하는지 알려주세요">
      <form action={saveRelationshipAction} className="step-card">
        <div className="field-grid">
          <TextAreaField initial={initial.mostImportant} label="연애에서 가장 중요하게 생각하는 것" name="mostImportant" />
          <TextField initial={initial.contactFrequency} label="편한 연락 빈도" name="contactFrequency" />
          <TextField initial={initial.meetingsPerWeek} label="일주일에 만나고 싶은 횟수" max={7} min={0} name="meetingsPerWeek" type="number" />
          <TextField initial={initial.affectionNeed} label="필요한 애정 표현 정도" name="affectionNeed" />
          <TextAreaField initial={initial.conflictResolution} label="갈등이 생겼을 때 원하는 해결 방식" name="conflictResolution" />
          <TextAreaField initial={initial.personalLifeBoundary} label="친구 관계와 개인 생활의 경계" name="personalLifeBoundary" />
          <SelectField initial={initial.closenessPace} label="가까워지는 속도" name="closenessPace" options={[["slow", "천천히"], ["balanced", "자연스럽게"], ["fast", "빠르게"]]} />
          <SelectField initial={initial.publicRelationship} label="공개 연애 선호" name="publicRelationship" options={[["private", "비공개가 편해요"], ["flexible", "상황에 따라 달라요"], ["public", "공개해도 괜찮아요"]]} />
          <SelectField initial={initial.longDistance} label="장거리 연애" name="longDistance" options={[["no", "어려워요"], ["maybe", "조건에 따라 가능해요"], ["yes", "가능해요"]]} />
          <TextAreaField initial={initial.marriageView} label="결혼에 대한 생각" name="marriageView" />
          <TextAreaField initial={initial.oppositeGenderFriends} label="이성 친구 문제에 대한 기준" name="oppositeGenderFriends" />
          <TextAreaField initial={initial.neverRepeat} label="연애에서 절대 반복하고 싶지 않은 경험" name="neverRepeat" />
          <TextAreaField initial={initial.learnedFromRelationship} label="이전 관계를 통해 배운 점" name="learnedFromRelationship" />
        </div>
        <StepActions back="/onboarding/personality" />
      </form>
    </OnboardingStep>
  );
}
