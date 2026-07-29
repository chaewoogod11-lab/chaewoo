import type { Metadata } from "next";

import {
  OnboardingStep,
  ScaleField,
  StepActions,
  TextAreaField,
} from "@/components/profile/onboarding-ui";
import { requireRole } from "@/features/auth/guard";
import { savePersonalityAction } from "@/features/profile/actions";
import { getOwnSectionPayload } from "@/features/profile/repository";

export const metadata: Metadata = { title: "나의 성향" };

const scaleQuestions = [
  ["initiatesConversation", "처음 보는 사람에게 먼저 말을 거는 편이다."],
  ["verbalEmotion", "감정을 말로 표현하는 편이다."],
  ["directConflictTalk", "갈등이 생기면 바로 대화하는 편이다."],
  ["logicInDecisions", "결정할 때 감정보다 논리를 중요하게 생각한다."],
  ["noticesMood", "상대방의 기분 변화를 빨리 알아차리는 편이다."],
  ["valuesPlanning", "약속과 시간 계획을 중요하게 생각한다."],
  ["enjoysNovelty", "새로운 경험을 즐기는 편이다."],
  ["frequentContact", "상대방에게 자주 연락하는 편이다."],
  ["activeAffection", "애정 표현을 적극적으로 하는 편이다."],
  ["needsAloneTime", "관계에서도 혼자만의 시간이 필요하다."],
  ["caresAboutEvaluation", "다른 사람의 평가를 많이 신경 쓰는 편이다."],
  ["needsConflictPause", "갈등이 생기면 잠시 혼자 생각할 시간이 필요하다."],
] as const;

export default async function PersonalityPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await requireRole(["member"]);
  const initial = await getOwnSectionPayload(session.user.id, "personality");
  const { error } = await searchParams;
  return (
    <OnboardingStep description="각 문항을 1점부터 5점까지 솔직하게 선택해주세요." error={error} step={4} title="사람들과 어떻게 관계를 맺나요?">
      <form action={savePersonalityAction} className="step-card">
        <div className="scale-list">
          {scaleQuestions.map(([name, label]) => (
            <ScaleField initial={initial[name]} key={name} label={label} name={name} />
          ))}
        </div>
        <div className="field-grid narrative-grid">
          <TextAreaField initial={initial.friendDescription} label="친구들은 나를 어떤 사람이라고 설명하나요?" name="friendDescription" />
          <TextAreaField initial={initial.greatestStrength} label="내가 생각하는 나의 가장 큰 장점" name="greatestStrength" />
          <TextAreaField initial={initial.recurringWeakness} label="가까운 관계에서 반복되는 나의 단점" name="recurringWeakness" />
          <TextAreaField initial={initial.becomingClose} label="사람들과 친해질 때 나는 어떤 모습인가요?" name="becomingClose" />
          <TextAreaField initial={initial.currentInterest} label="요즘 나를 가장 잘 보여주는 관심사" name="currentInterest" />
        </div>
        <StepActions back="/onboarding/lifestyle" />
      </form>
    </OnboardingStep>
  );
}
