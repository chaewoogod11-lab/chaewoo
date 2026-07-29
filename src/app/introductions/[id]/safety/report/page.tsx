import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import { submitMemberReportAction } from "@/features/safety/actions";

export const metadata: Metadata = { title: "안전 문제 신고" };

export default async function SafetyReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole(["member"]);
  const proposalId = z.string().uuid().safeParse((await params).id).data;
  if (!proposalId) notFound();
  return (
    <section className="dashboard">
      <p className="eyebrow">안전·신뢰 신고</p>
      <h1>소개 이후 문제가 있었나요?</h1>
      <div className="privacy-explanation">
        <strong>현재 신체적 위험이 있다면 앱 답변을 기다리지 마세요.</strong>
        <p>
          안전한 장소로 이동하고 현지 긴급 서비스나 믿을 수 있는 사람에게
          즉시 도움을 요청해주세요. 신고 내용은 상대방에게 공개되지
          않습니다.
        </p>
      </div>
      <form action={submitMemberReportAction} className="settings-card">
        <input name="proposalId" type="hidden" value={proposalId} />
        <label className="field">
          <span>문제 유형</span>
          <select name="category" required>
            <option value="profile_or_photo_mismatch">프로필·사진 불일치</option>
            <option value="lost_contact">갑작스러운 연락 중단</option>
            <option value="cancelled_meeting">만남 취소</option>
            <option value="no_show">노쇼</option>
            <option value="harassment">괴롭힘</option>
            <option value="insult_or_threat">모욕·위협</option>
            <option value="unwanted_sexual_behavior">원치 않는 성적 행동</option>
            <option value="money_request_or_scam">금전 요구·사기 의심</option>
            <option value="impersonation">사칭</option>
            <option value="privacy_violation">개인정보 침해</option>
            <option value="off_platform_solicitation">외부 영업·권유</option>
            <option value="physical_threat_or_emergency">신체 위협·긴급 위험</option>
            <option value="other">기타</option>
          </select>
        </label>
        <label className="field">
          <span>무슨 일이 있었는지 알려주세요</span>
          <textarea maxLength={5000} minLength={20} name="description" required rows={8} />
        </label>
        <label className="field">
          <span>발생 시각 (선택)</span>
          <input name="occurredAt" type="datetime-local" />
        </label>
        <fieldset className="settings-card">
          <legend>노쇼·취소 관련 정보</legend>
          <label className="field">
            <span>약속 날짜</span>
            <input name="meetingDate" type="date" />
          </label>
          <label className="field">
            <span>대략적인 약속 시간</span>
            <input maxLength={100} name="meetingApproximateTime" />
          </label>
          <label className="field">
            <span>상대방이 취소 연락을 했나요?</span>
            <select name="cancellationNoticeProvided">
              <option value="">해당 없음</option>
              <option value="true">예</option>
              <option value="false">아니요</option>
            </select>
          </label>
          <label className="field">
            <span>회원님이 연락을 시도했나요?</span>
            <select name="reporterAttemptedContact">
              <option value="">해당 없음</option>
              <option value="true">예</option>
              <option value="false">아니요</option>
            </select>
          </label>
        </fieldset>
        <fieldset className="settings-card">
          <legend>프로필 불일치 항목</legend>
          {[
            ["photo", "사진"],
            ["age", "나이"],
            ["school", "학교"],
            ["occupation", "직업"],
            ["smoking", "흡연"],
            ["other", "기타"],
          ].map(([value, label]) => (
            <label className="checkbox-field" key={value}>
              <input name="mismatchFields" type="checkbox" value={value} />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
        <label className="checkbox-field">
          <input name="contactOngoing" type="checkbox" />
          <span>현재도 상대방과 연락 중입니다.</span>
        </label>
        <label className="checkbox-field">
          <input name="currentlyUnsafe" type="checkbox" />
          <span>현재 안전하지 않다고 느낍니다.</span>
        </label>
        <label className="checkbox-field">
          <input name="wantsBlock" type="checkbox" />
          <span>앞으로 이 회원과 다시 소개되지 않도록 차단합니다.</span>
        </label>
        <label className="checkbox-field">
          <input name="wantsSupportContact" type="checkbox" />
          <span>지원팀의 추가 안내를 받고 싶습니다.</span>
        </label>
        <button className="button button-primary" type="submit">
          비공개 신고 접수
        </button>
      </form>
    </section>
  );
}
