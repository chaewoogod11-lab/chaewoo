import type { Metadata } from "next";
import Link from "next/link";

import { getProductConfig } from "@/config/product";
import { requireRole } from "@/features/auth/guard";
import { submitProfileAction } from "@/features/profile/actions";
import { PROFILE_SECTIONS } from "@/features/profile/constants";
import { getOwnProfileWorkspace } from "@/features/profile/repository";

export const metadata: Metadata = { title: "프로필 최종 확인" };

const labels = {
  basic: "기본 프로필",
  lifestyle: "나의 일상",
  personality: "나의 성향",
  relationship: "연애관",
  preferences: "선호 조건",
  introduction: "소개문",
} as const;

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await requireRole(["member"]);
  const workspace = await getOwnProfileWorkspace(session.user.id);
  const requiredPhotoCount = getProductConfig().profile.requiredPhotoCount;
  const revision = workspace.revisions[0];
  const completeSections = new Set(revision?.sections.map((section) => section.section));
  const allSectionsComplete = PROFILE_SECTIONS.every((section) => completeSections.has(section));
  const photosComplete = workspace.photos.length === requiredPhotoCount;
  const canSubmit = allSectionsComplete && photosComplete && workspace.status === "draft";
  const { error } = await searchParams;

  return (
    <section className="onboarding-shell review-shell">
      <header className="step-heading">
        <p className="eyebrow">최종 확인</p>
        <h1>제출 전에 한 번 더 확인해주세요</h1>
        <p>제출 후에는 운영자 검수가 끝나거나 변경 요청을 받기 전까지 수정할 수 없습니다.</p>
      </header>
      {error ? <p className="form-message">{error}</p> : null}
      <div className="review-grid">
        {PROFILE_SECTIONS.map((section) => (
          <article className="review-item" key={section}>
            <span className={completeSections.has(section) ? "check-complete" : "check-missing"}>
              {completeSections.has(section) ? "작성 완료" : "작성 필요"}
            </span>
            <h2>{labels[section]}</h2>
            <Link href={`/onboarding/${section}`}>확인·수정</Link>
          </article>
        ))}
        <article className="review-item">
          <span className={photosComplete ? "check-complete" : "check-missing"}>
            {workspace.photos.length}/{requiredPhotoCount}장
          </span>
          <h2>프로필 사진</h2>
          <Link href="/onboarding/photos">확인·수정</Link>
        </article>
      </div>
      <div className="submission-card">
        <h2>제출하면 검수가 시작됩니다</h2>
        <p>사진과 작성 내용을 운영자가 확인합니다. 다른 일반 회원은 프로필이나 사진을 검색하거나 열람할 수 없습니다.</p>
        <form action={submitProfileAction}>
          <button className="button button-primary" disabled={!canSubmit} type="submit">
            프로필 검수 요청하기
          </button>
        </form>
        {!canSubmit ? <p className="hero-note">누락된 단계와 사진을 모두 완료해주세요.</p> : null}
      </div>
    </section>
  );
}
