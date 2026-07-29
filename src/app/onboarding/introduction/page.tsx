import type { Metadata } from "next";

import {
  OnboardingStep,
  StepActions,
  TextAreaField,
} from "@/components/profile/onboarding-ui";
import { requireRole } from "@/features/auth/guard";
import { saveIntroductionAction } from "@/features/profile/actions";
import { getOwnSectionPayload } from "@/features/profile/repository";

export const metadata: Metadata = { title: "소개문" };

export default async function IntroductionPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await requireRole(["member"]);
  const initial = await getOwnSectionPayload(session.user.id, "introduction");
  const { error } = await searchParams;
  return (
    <OnboardingStep description="조건표보다 사람다운 맥락이 드러나도록 편안한 문장으로 적어주세요." error={error} step={7} title="처음 소개받는 사람에게 나를 알려주세요">
      <form action={saveIntroductionAction} className="step-card">
        <div className="field-grid">
          <TextAreaField help="80자 이상 작성해주세요." initial={initial.introduction} label="나를 소개하는 짧은 글" minLength={80} name="introduction" />
          <TextAreaField initial={initial.mainFocus} label="요즘 가장 많은 시간을 쓰는 일" name="mainFocus" />
          <TextAreaField initial={initial.memorableExperience} label="최근 가장 기억에 남은 경험" name="memorableExperience" />
          <TextAreaField initial={initial.wantToDoTogether} label="상대방과 함께 해보고 싶은 일" name="wantToDoTogether" />
          <TextAreaField initial={initial.firstMeetingTopic} label="첫 만남에서 나누고 싶은 이야기" name="firstMeetingTopic" />
          <TextAreaField initial={initial.goodRelationship} label="본인이 생각하는 좋은 연애" name="goodRelationship" />
        </div>
        <StepActions back="/onboarding/preferences" label="저장하고 최종 확인하기" />
      </form>
    </OnboardingStep>
  );
}
