import type { Metadata } from "next";

import {
  OnboardingStep,
  SelectField,
  StepActions,
  TextField,
} from "@/components/profile/onboarding-ui";
import { requireRole } from "@/features/auth/guard";
import { saveBasicAction } from "@/features/profile/actions";
import { getOwnSectionPayload } from "@/features/profile/repository";

export const metadata: Metadata = { title: "기본 프로필" };

export default async function BasicProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await requireRole(["member"]);
  const initial = await getOwnSectionPayload(session.user.id, "basic");
  const { error } = await searchParams;

  return (
    <OnboardingStep
      description="실명과 연락처는 공개하지 않습니다. 상대에게 보여줄 정보만 차분히 정리해주세요."
      error={error}
      step={1}
      title="상대방에게 어떻게 소개될까요?"
    >
      <form action={saveBasicAction} className="step-card">
        <div className="field-grid">
          <TextField initial={initial.nickname} label="닉네임" maxLength={20} name="nickname" />
          <TextField initial={initial.heightCm} label="키(cm)" max={230} min={120} name="heightCm" type="number" />
          <TextField initial={initial.region} label="거주 및 활동 지역" name="region" />
          <TextField initial={initial.occupationOrSchool} label="직업 또는 학교" name="occupationOrSchool" />
          <TextField initial={initial.field} label="전공 또는 업무 분야" name="field" />
          <SelectField
            initial={initial.smoking}
            label="흡연 여부"
            name="smoking"
            options={[
              ["never", "비흡연"],
              ["sometimes", "가끔"],
              ["regularly", "정기적으로"],
            ]}
          />
          <SelectField
            initial={initial.drinking}
            label="음주 빈도"
            name="drinking"
            options={[
              ["never", "마시지 않음"],
              ["monthly", "월 1~2회"],
              ["weekly_1", "주 1회"],
              ["weekly_2_plus", "주 2회 이상"],
            ]}
          />
          <TextField initial={initial.religion} label="종교" name="religion" />
          <SelectField
            initial={initial.military}
            label="병역 여부"
            name="military"
            options={[
              ["not_applicable", "해당 없음"],
              ["completed", "군필"],
              ["exempt", "면제"],
              ["serving", "복무 중"],
              ["prefer_not_to_say", "응답하지 않음"],
            ]}
          />
          <TextField
            help="쉼표로 구분해주세요. 예: 한국어, 영어"
            initial={Array.isArray(initial.languages) ? initial.languages.join(", ") : ""}
            label="사용 언어"
            name="languages"
          />
          <SelectField
            initial={initial.relationshipGoal}
            label="현재 연애 목적"
            name="relationshipGoal"
            options={[
              ["serious", "진지한 연애를 하고 싶어요"],
              ["slow_serious", "좋은 사람을 천천히 알아가고 싶어요"],
              ["not_casual", "명확하지 않지만 가벼운 만남은 원하지 않아요"],
              ["marriage_minded", "결혼까지 생각할 수 있는 관계를 찾고 있어요"],
            ]}
          />
        </div>
        <StepActions />
      </form>
    </OnboardingStep>
  );
}
