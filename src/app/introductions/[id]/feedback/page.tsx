import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import {
  skipFeedbackAction,
  submitFeedbackAction,
} from "@/features/feedback/actions";
import { getOwnFeedbackRequest } from "@/features/feedback/repository";

export const metadata: Metadata = { title: "소개 피드백 작성" };

const labels: Record<string, string> = {
  initial_conversation: "첫 대화는 어떠셨나요?",
  first_meeting: "첫 만남은 어떻게 진행됐나요?",
  relationship_outcome: "이 소개는 지금 어떻게 이어지고 있나요?",
};

export default async function IntroductionFeedbackPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ request?: string }>;
}) {
  const session = await requireRole(["member"]);
  const proposalId = z.string().uuid().safeParse((await params).id).data;
  const requestId = z
    .string()
    .uuid()
    .safeParse((await searchParams).request).data;
  if (!proposalId || !requestId) notFound();
  const row = await getOwnFeedbackRequest(session.user.id, requestId);
  if (!row || row.request.proposalId !== proposalId || !row.due) notFound();
  const answers = row.answers ?? {};
  const checkpoint = row.request.checkpoint;
  return (
    <section className="dashboard">
      <p className="eyebrow">소개 이후 비공개 확인</p>
      <h1>{labels[checkpoint]}</h1>
      <p className="privacy-note">
        상대방은 이 답변과 수정 이력을 볼 수 없습니다. 안전 문제가 있었다면
        피드백 대신 별도 신고 기능을 이용해주세요.
      </p>
      <form action={submitFeedbackAction} className="settings-card">
        <input name="requestId" type="hidden" value={requestId} />
        <input name="checkpoint" type="hidden" value={checkpoint} />
        {checkpoint === "initial_conversation" ? (
          <label className="field">
            <span>대화 상태</span>
            <select
              defaultValue={String(answers.conversationStatus ?? "contact_started")}
              name="conversationStatus"
            >
              <option value="contact_started">연락을 시작했어요</option>
              <option value="not_contacted">아직 연락하지 않았어요</option>
              <option value="conversation_natural">대화가 자연스러웠어요</option>
              <option value="conversation_stopped">대화가 중단됐어요</option>
              <option value="uncomfortable">불편함이 있었어요</option>
            </select>
          </label>
        ) : null}
        {checkpoint === "first_meeting" ? (
          <label className="field">
            <span>만남 상태</span>
            <select
              defaultValue={String(answers.meetingStatus ?? "not_met")}
              name="meetingStatus"
            >
              <option value="not_met">아직 만나지 않았어요</option>
              <option value="planned">만남을 약속했어요</option>
              <option value="met">만났어요</option>
              <option value="cancelled">만남이 취소됐어요</option>
              <option value="no_show">약속 장소에 나타나지 않았어요</option>
            </select>
          </label>
        ) : null}
        {checkpoint === "relationship_outcome" ? (
          <label className="field">
            <span>현재 상태</span>
            <select
              defaultValue={String(
                answers.relationshipOutcome ?? "prefer_not_to_answer",
              )}
              name="relationshipOutcome"
            >
              <option value="want_second_date">다시 만나고 싶어요</option>
              <option value="learn_more">조금 더 알아가고 있어요</option>
              <option value="not_romantic">연인 관계로는 이어지지 않았어요</option>
              <option value="ended_contact">연락을 종료했어요</option>
              <option value="started_relationship">교제를 시작했어요</option>
              <option value="prefer_not_to_answer">답변하지 않을게요</option>
            </select>
          </label>
        ) : null}
        {[
          ["profileMatchRating", "소개 프로필과 실제 모습의 일치도"],
          ["operatorReasonRating", "운영자의 소개 이유가 와닿은 정도"],
          ["conversationFitRating", "대화 방식의 편안함"],
          ["lifestyleFitRating", "생활 방식의 어울림"],
        ].map(([name, label]) => (
          <label className="field" key={name}>
            <span>{label} (선택)</span>
            <select
              defaultValue={String(answers[name!] ?? "")}
              name={name}
            >
              <option value="">답변하지 않음</option>
              {[1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label className="field">
          <span>다음 소개에서 더 고려했으면 하는 점 (선택)</span>
          <textarea
            defaultValue={String(answers.nextIntroductionImprovement ?? "")}
            maxLength={2000}
            name="nextIntroductionImprovement"
            rows={5}
          />
        </label>
        <button className="button button-primary" type="submit">
          비공개 답변 저장
        </button>
      </form>
      <form action={skipFeedbackAction}>
        <input name="requestId" type="hidden" value={requestId} />
        <input name="checkpoint" type="hidden" value={checkpoint} />
        <button className="button button-secondary" type="submit">
          이번 질문은 건너뛰기
        </button>
      </form>
      <Link href="/feedback">피드백 목록으로</Link>
    </section>
  );
}
