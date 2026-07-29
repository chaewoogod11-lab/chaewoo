import type { Metadata } from "next";
import Link from "next/link";

import { LogoutButton } from "@/components/auth/logout-button";
import { requireRole } from "@/features/auth/guard";
import {
  pauseMatchingAction,
  resumeMatchingAction,
} from "@/features/profile/actions";
import { PROFILE_SECTIONS, type ProfileStatus } from "@/features/profile/constants";
import { getOwnProfileWorkspace } from "@/features/profile/repository";

export const metadata: Metadata = { title: "내 대시보드" };

const statusCopy: Record<
  ProfileStatus,
  { label: string; title: string; body: string }
> = {
  draft: {
    label: "작성 중",
    title: "프로필을 이어서 완성해주세요",
    body: "작성한 내용은 단계마다 저장됩니다. 준비가 되면 최종 확인 후 검수를 요청해주세요.",
  },
  submitted: {
    label: "제출 완료",
    title: "프로필 검수를 기다리고 있어요",
    body: "제출한 답변과 사진을 순서대로 확인합니다. 검수가 시작되기 전까지 안전하게 보관됩니다.",
  },
  under_review: {
    label: "검수 중",
    title: "프로필을 확인하고 있습니다",
    body: "운영자가 사진과 작성 내용을 검토하고 있습니다. 결과가 정리되면 이 화면에 반영됩니다.",
  },
  changes_requested: {
    label: "수정 요청",
    title: "확인이 필요한 내용이 있어요",
    body: "아래 안내를 확인하고 필요한 항목을 수정한 뒤 다시 검수를 요청해주세요.",
  },
  approved: {
    label: "검수 승인",
    title: "소개할 만한 사람을 검토하고 있어요",
    body: "서로의 생활 방식과 관계 기대가 잘 맞는지 살핀 뒤 소개할 이유가 충분할 때 안내합니다.",
  },
  rejected: {
    label: "등록 보류",
    title: "현재 프로필은 승인되지 않았어요",
    body: "아래 안내를 확인해 새 버전으로 수정하고 다시 제출할 수 있습니다.",
  },
  paused: {
    label: "매칭 일시정지",
    title: "프로필은 그대로 안전하게 보관 중이에요",
    body: "새로운 소개 검토만 멈춘 상태입니다. 원할 때 다시 시작할 수 있습니다.",
  },
};

function continuationPath(sections: Set<string>, photoCount: number): string {
  if (!sections.has("basic")) return "/onboarding/basic";
  if (photoCount !== 3) return "/onboarding/photos";
  const remaining = PROFILE_SECTIONS.filter((section) => !sections.has(section));
  return remaining[0] ? `/onboarding/${remaining[0]}` : "/onboarding/review";
}

export default async function DashboardPage() {
  const session = await requireRole(["member"]);
  const workspace = await getOwnProfileWorkspace(session.user.id);
  const status = workspace.status as ProfileStatus;
  const copy = statusCopy[status];
  const revision = workspace.revisions[0];
  const completedSections = new Set(revision?.sections.map((section) => section.section));
  const continueHref = continuationPath(completedSections, workspace.photos.length);
  const latestReview = workspace.reviews[0];
  const reviewMessage =
    latestReview &&
    (latestReview.decision === "changes_requested" ||
      latestReview.decision === "rejected")
      ? latestReview.memberMessage
      : null;

  return (
    <section className="dashboard">
      <header className="dashboard-heading">
        <div>
          <p className="eyebrow">내 프로필</p>
          <h1>{session.user.name}님, 반가워요.</h1>
        </div>
        <span className={`status-pill status-${status}`}>{copy.label}</span>
      </header>

      <div className="dashboard-grid">
        <article className="status-card dashboard-status">
          <p className="completion-label">
            프로필 완성도 <strong>{workspace.completionPercent}%</strong>
          </p>
          <progress
            aria-label={`프로필 완성도 ${workspace.completionPercent}%`}
            className="progress-track"
            max={100}
            value={workspace.completionPercent}
          />
          <h2>{copy.title}</h2>
          <p className="lead">{copy.body}</p>
          {reviewMessage ? (
            <div className="review-message">
              <strong>운영자 안내</strong>
              <p>{reviewMessage}</p>
            </div>
          ) : null}
          {(status === "draft" ||
            status === "changes_requested" ||
            status === "rejected") && (
            <Link className="button button-primary" href={continueHref}>
              {status === "draft" ? "프로필 이어 쓰기" : "수정 시작하기"}
            </Link>
          )}
          {status === "approved" ? (
            <Link className="button button-secondary" href="/onboarding/basic">
              새 버전으로 프로필 수정
            </Link>
          ) : null}
        </article>

        <aside className="dashboard-menu">
          <h2>빠른 메뉴</h2>
          <Link href="/introductions">받은 소개</Link>
          <Link href="/feedback">소개 이후 피드백</Link>
          <Link href="/support">지원 요청</Link>
          <Link href="/notifications">알림</Link>
          <Link href="/onboarding/review">내 프로필 확인</Link>
          <Link href="/onboarding/photos">사진 관리</Link>
          <Link href="/onboarding/preferences">선호 조건</Link>
          <Link href="/settings">계정·개인정보 설정</Link>
          <div className="verification-row">
            <span>휴대전화 인증</span>
            <strong>{session.user.phoneNumberVerified ? "완료" : "필요"}</strong>
          </div>
        </aside>
      </div>

      {status === "approved" ? (
        <section className="pause-card">
          <div>
            <h2>잠시 소개 검토를 멈출까요?</h2>
            <p>프로필과 검수 상태는 유지되며, 원할 때 다시 시작할 수 있습니다.</p>
          </div>
          <form action={pauseMatchingAction}>
            <label className="checkbox-field">
              <input name="confirmation" required type="checkbox" />
              <span>매칭 일시정지를 확인합니다.</span>
            </label>
            <button className="button button-secondary" type="submit">
              매칭 일시정지
            </button>
          </form>
        </section>
      ) : null}

      {status === "paused" ? (
        <section className="pause-card">
          <div>
            <h2>다시 소개 검토를 시작할까요?</h2>
            <p>재개하면 승인 상태로 돌아가 소개 후보 검토 대상에 포함됩니다.</p>
          </div>
          <form action={resumeMatchingAction}>
            <button className="button button-primary" type="submit">
              매칭 다시 시작
            </button>
          </form>
        </section>
      ) : null}

      <div className="dashboard-logout">
        <LogoutButton />
      </div>
    </section>
  );
}
