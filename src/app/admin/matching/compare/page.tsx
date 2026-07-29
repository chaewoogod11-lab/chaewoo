import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ageOnDate, currentDateInKorea } from "@/features/auth/validation";
import { createDraftProposalAction } from "@/features/matching/actions";
import { eligibilityRuleLabels } from "@/features/matching/eligibility";
import { getCandidateComparison } from "@/features/matching/repository";
import type { MatchingProfile } from "@/features/matching/types";

export const metadata: Metadata = { title: "후보 비교" };

function formatValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join(", ");
  return typeof value === "object" && value !== null
    ? JSON.stringify(value)
    : String(value ?? "");
}

function ProfileColumn({ profile }: { profile: MatchingProfile }) {
  return (
    <article className="comparison-column">
      <div className="admin-photo-grid">
        {profile.photoIds.map((id, index) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img alt={`${profile.legalName} 승인 사진 ${index + 1}`} key={id} src={`/api/profile/photos/${id}`} />
        ))}
      </div>
      <h2>{profile.legalName} · {ageOnDate(profile.birthDate, currentDateInKorea())}세</h2>
      <p>{profile.sections.basic.region} · {profile.affiliation} · {profile.occupation}</p>
      {Object.entries(profile.sections).map(([section, payload]) => (
        <details key={section}>
          <summary>{section}</summary>
          <dl>
            {Object.entries(payload).map(([key, value]) => (
              <div key={key}><dt>{key}</dt><dd>{formatValue(value)}</dd></div>
            ))}
          </dl>
        </details>
      ))}
    </article>
  );
}

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ a?: string; b?: string; result?: string }>;
}) {
  const query = await searchParams;
  const a = z.string().uuid().safeParse(query.a).data;
  const b = z.string().uuid().safeParse(query.b).data;
  if (!a || !b || a === b) notFound();
  const comparison = await getCandidateComparison(a, b);
  const { compatibility } = comparison;

  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">나란히 비교</p>
          <h1>{comparison.a.legalName} × {comparison.b.legalName}</h1>
          <p>회원 입력 사실, 계산 지표, 내부 메모를 분리해 표시합니다. 이 화면에서 프로필은 수정할 수 없습니다.</p>
        </div>
      </header>
      {query.result === "invalid" ? <p className="form-message">두 회원에게 전달할 이유를 각각 120자·3문장 이상으로 구체적으로 작성해주세요. 연락처와 내부 표현은 사용할 수 없습니다.</p> : null}

      <section className="admin-panel calculated-panel">
        <div className="panel-heading"><h2>계산된 내부 보조 지표</h2><span>회원 비공개</span></div>
        <div className="score-grid">
          <article><span>A가 B의 선호에 맞는 정도</span><strong>{compatibility.aToB.total}</strong></article>
          <article><span>B가 A의 선호에 맞는 정도</span><strong>{compatibility.bToA.total}</strong></article>
          <article><span>낮은 방향 점수</span><strong>{compatibility.mutualMinimum}</strong></article>
          <article><span>하드 조건</span><strong>{compatibility.eligible ? "충족" : "불충족"}</strong></article>
        </div>
        {compatibility.eligibilityReasons.length > 0 ? (
          <ul>{compatibility.eligibilityReasons.map((reason) => <li key={reason}>{eligibilityRuleLabels[reason]}</li>)}</ul>
        ) : null}
        <p>공통 특성: {compatibility.sharedTraits.join(", ") || "뚜렷한 공통 항목 없음"}</p>
        <p>주의할 차이: {compatibility.importantConflicts.join(", ") || "계산상 중요한 충돌 없음"}</p>
      </section>

      <div className="member-comparison-grid">
        <ProfileColumn profile={comparison.a} />
        <ProfileColumn profile={comparison.b} />
      </div>

      <section className="admin-panel internal-notes-panel">
        <h2>기존 내부 메모</h2>
        <div className="member-comparison-grid">
          <div>{comparison.notesA.map((note) => <p key={note.id}>{note.body}</p>)}</div>
          <div>{comparison.notesB.map((note) => <p key={note.id}>{note.body}</p>)}</div>
        </div>
        <p>이 두 회원 조합의 이전 제안: {comparison.history.length}건</p>
      </section>

      <section className="admin-panel proposal-compose">
        <h2>소개 제안 초안 만들기</h2>
        <form action={createDraftProposalAction}>
          <input name="memberAProfileId" type="hidden" value={a} />
          <input name="memberBProfileId" type="hidden" value={b} />
          <label className="field"><span>공유 내부 판단 근거</span><textarea maxLength={3000} minLength={20} name="internalRationale" required rows={5} /><small>운영자와 관리자에게만 보입니다.</small></label>
          <div className="member-comparison-grid">
            <label className="field"><span>{comparison.a.legalName}님에게 보여줄 소개 이유</span><textarea maxLength={2000} minLength={120} name="memberAReason" required rows={9} /><small>{comparison.b.legalName}님의 어떤 실제 특성이 잘 맞는지 3문장 이상 작성합니다.</small></label>
            <label className="field"><span>{comparison.b.legalName}님에게 보여줄 소개 이유</span><textarea maxLength={2000} minLength={120} name="memberBReason" required rows={9} /><small>{comparison.a.legalName}님의 어떤 실제 특성이 잘 맞는지 3문장 이상 작성합니다.</small></label>
          </div>
          <label className="field"><span>내부 메모</span><textarea maxLength={3000} name="internalNotes" rows={4} /></label>
          <label className="field"><span>재소개 관리자 승인 사유</span><textarea maxLength={1000} name="repeatOverrideReason" rows={3} /><small>이전 소개가 있는 경우 관리자만 10자 이상의 명시적 사유로 허용할 수 있습니다.</small></label>
          <button className="button button-primary">초안 만들기</button>
        </form>
      </section>
    </>
  );
}
