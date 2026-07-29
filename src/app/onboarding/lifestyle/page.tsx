import type { Metadata } from "next";

import {
  OnboardingStep,
  ScaleField,
  SelectField,
  StepActions,
  TextAreaField,
  TextField,
} from "@/components/profile/onboarding-ui";
import { requireRole } from "@/features/auth/guard";
import { saveLifestyleAction } from "@/features/profile/actions";
import { getOwnSectionPayload } from "@/features/profile/repository";

export const metadata: Metadata = { title: "나의 일상" };

export default async function LifestylePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await requireRole(["member"]);
  const initial = await getOwnSectionPayload(session.user.id, "lifestyle");
  const { error } = await searchParams;
  return (
    <OnboardingStep description="정답보다 실제 생활 리듬이 중요합니다." error={error} step={3} title="평소 어떤 하루를 보내나요?">
      <form action={saveLifestyleAction} className="step-card">
        <div className="field-grid">
          <TextAreaField initial={initial.weekdayRoutine} label="평일에는 주로 어떻게 시간을 보내나요?" name="weekdayRoutine" />
          <TextAreaField initial={initial.weekendStyle} label="주말에는 집에서 쉬는 편인가요, 밖에 나가는 편인가요?" name="weekendStyle" />
          <SelectField initial={initial.socialGroupSize} label="사람을 만날 때 선호하는 규모" name="socialGroupSize" options={[["small", "소수"], ["mixed", "상황에 따라 달라요"], ["large", "여러 명"]]} />
          <TextField initial={initial.exerciseFrequency} label="운동이나 취미 활동 빈도" name="exerciseFrequency" />
          <ScaleField initial={initial.drinkingEnjoyment} label="술자리를 즐기는 편이다" name="drinkingEnjoyment" />
          <ScaleField initial={initial.planningStyle} label="계획적으로 움직이는 편이다" name="planningStyle" />
          <ScaleField initial={initial.aloneTimeNeed} label="혼자 보내는 시간이 많이 필요하다" name="aloneTimeNeed" />
          <SelectField initial={initial.sleepSchedule} label="생활 시간대" name="sleepSchedule" options={[["early", "일찍 자고 일찍 일어나요"], ["flexible", "일정에 따라 달라요"], ["late", "늦게 자고 늦게 일어나요"]]} />
          <TextAreaField initial={initial.currentJoy} label="최근 가장 즐겁게 하고 있는 일" name="currentJoy" />
          <TextAreaField initial={initial.idealDayOff} label="쉬는 날 가장 이상적인 하루" name="idealDayOff" />
        </div>
        <StepActions back="/onboarding/photos" />
      </form>
    </OnboardingStep>
  );
}
