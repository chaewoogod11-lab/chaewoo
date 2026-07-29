import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";

import { ageOnDate, currentDateInKorea } from "@/features/auth/validation";
import { excludeCandidateAction } from "@/features/matching/actions";
import {
  listCandidatePool,
  listEligibleCandidates,
  type CandidateFilters,
} from "@/features/matching/repository";

export const metadata: Metadata = { title: "소개 후보" };

function optionalNumber(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = z.coerce.number().int().min(18).max(100).safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

function waitingDays(approvedAt: Date | null, now = new Date()): string {
  if (!approvedAt) return "-";
  return `${Math.max(0, Math.floor((now.getTime() - approvedAt.getTime()) / 86_400_000))}일`;
}

export default async function CandidatePoolPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const value = (key: string) =>
    typeof query[key] === "string" ? query[key] as string : undefined;
  const baseId = z.string().uuid().safeParse(value("base")).data;
  const filters: CandidateFilters = {
    query: value("q"),
    minAge: optionalNumber(value("minAge")),
    maxAge: optionalNumber(value("maxAge")),
    gender: z.enum(["woman", "man", "non_binary"]).safeParse(value("gender")).data,
    region: value("region"),
    affiliation: value("affiliation"),
    occupation: value("occupation"),
    smoking: z.enum(["never", "sometimes", "regularly"]).safeParse(value("smoking")).data,
    drinking: z.enum(["never", "monthly", "weekly_1", "weekly_2_plus"]).safeParse(value("drinking")).data,
    religion: value("religion"),
    relationshipGoal: z.enum(["serious", "slow_serious", "not_casual", "marriage_minded"]).safeParse(value("relationshipGoal")).data,
  };
  const [pool, eligible] = await Promise.all([
    listCandidatePool(filters),
    baseId ? listEligibleCandidates(baseId) : Promise.resolve([]),
  ]);
  const base = baseId ? pool.find((profile) => profile.profileId === baseId) : undefined;

  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">후보 풀</p>
          <h1>{baseId ? "상호 자격을 만족하는 후보" : "기준 회원을 선택하세요"}</h1>
          <p>이 목록은 승인·활성·본인 인증 조건을 서버에서 통과한 회원만 포함합니다.</p>
        </div>
        <Link className="button button-secondary" href="/admin/matching/proposals">제안 목록</Link>
      </header>
      <form className="admin-filters matching-filters">
        {baseId ? <input name="base" type="hidden" value={baseId} /> : null}
        <label>검색<input defaultValue={value("q")} name="q" placeholder="이름, 학교·회사, 직업" /></label>
        <label>최소 나이<input defaultValue={value("minAge")} inputMode="numeric" name="minAge" /></label>
        <label>최대 나이<input defaultValue={value("maxAge")} inputMode="numeric" name="maxAge" /></label>
        <label>성별<select defaultValue={value("gender") ?? ""} name="gender"><option value="">전체</option><option value="woman">여성</option><option value="man">남성</option><option value="non_binary">논바이너리</option></select></label>
        <label>지역<input defaultValue={value("region")} name="region" /></label>
        <label>학교·회사<input defaultValue={value("affiliation")} name="affiliation" /></label>
        <label>직업<input defaultValue={value("occupation")} name="occupation" /></label>
        <label>흡연<select defaultValue={value("smoking") ?? ""} name="smoking"><option value="">전체</option><option value="never">비흡연</option><option value="sometimes">가끔</option><option value="regularly">흡연</option></select></label>
        <label>음주<select defaultValue={value("drinking") ?? ""} name="drinking"><option value="">전체</option><option value="never">안 함</option><option value="monthly">월 1~2회</option><option value="weekly_1">주 1회</option><option value="weekly_2_plus">주 2회 이상</option></select></label>
        <label>종교<input defaultValue={value("religion")} name="religion" /></label>
        <label>관계 목표<select defaultValue={value("relationshipGoal") ?? ""} name="relationshipGoal"><option value="">전체</option><option value="serious">진지한 만남</option><option value="slow_serious">천천히 진지하게</option><option value="not_casual">가벼운 만남 아님</option><option value="marriage_minded">결혼 지향</option></select></label>
        <button className="button button-secondary">필터 적용</button>
      </form>

      {baseId ? (
        <>
          <section className="admin-panel">
            <div className="panel-heading"><h2>기준 회원</h2><Link href="/admin/matching/candidates">기준 변경</Link></div>
            <p><strong>{base?.legalName ?? baseId}</strong> · 내부 지표는 회원에게 공개되지 않습니다.</p>
          </section>
          <div className="candidate-grid">
            {eligible.map(({ candidate, compatibility, waitingDays, previousProposalCount }) => (
              <article className="admin-panel candidate-card" key={candidate.profileId}>
                <div><span className="status-pill">하드 조건 충족</span><small>대기 {waitingDays}일</small></div>
                <h2>{candidate.legalName} · {ageOnDate(candidate.birthDate, currentDateInKorea())}세</h2>
                <p>{candidate.sections.basic.region} · {candidate.affiliation} · {candidate.occupation} · 이전 제안 {previousProposalCount}건</p>
                <dl>
                  <div><dt>A→B 선호 적합</dt><dd>{compatibility.aToB.total}</dd></div>
                  <div><dt>B→A 선호 적합</dt><dd>{compatibility.bToA.total}</dd></div>
                  <div><dt>낮은 방향 점수</dt><dd>{compatibility.mutualMinimum}</dd></div>
                </dl>
                <p className="privacy-note">이 점수는 후보 정렬을 위한 내부 보조 지표이며 과학적 궁합이나 회원 평가가 아닙니다.</p>
                <div className="review-actions">
                  <Link className="button button-primary" href={`/admin/matching/compare?a=${baseId}&b=${candidate.profileId}`}>나란히 비교</Link>
                  <form action={excludeCandidateAction}>
                    <input name="baseProfileId" type="hidden" value={baseId} />
                    <input name="candidateProfileId" type="hidden" value={candidate.profileId} />
                    <input aria-label="제외 메모" maxLength={1000} name="note" placeholder="선택 메모" />
                    <button className="button button-secondary">후보에서 제외</button>
                  </form>
                </div>
              </article>
            ))}
          </div>
          {eligible.length === 0 ? <p className="empty-state">현재 상호 필수 조건을 만족하는 후보가 없습니다.</p> : null}
        </>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>회원</th><th>나이·성별</th><th>지역</th><th>학교·회사 / 직업</th><th>대기</th><th>상태</th><th /></tr></thead>
            <tbody>
              {pool.map((profile) => (
                <tr key={profile.profileId}>
                  <td><strong>{profile.legalName}</strong><small>{profile.sections.basic.nickname}</small></td>
                  <td>{ageOnDate(profile.birthDate, currentDateInKorea())}세 · {profile.gender}</td>
                  <td>{profile.sections.basic.region}</td>
                  <td>{profile.affiliation} / {profile.occupation}</td>
                  <td>{waitingDays(profile.approvedAt)}</td>
                  <td>{profile.hasActiveProposal ? "활성 제안 참여 중" : "후보 가능"}</td>
                  <td>{profile.hasActiveProposal ? null : <Link href={`/admin/matching/candidates?base=${profile.profileId}`}>기준으로 선택</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
