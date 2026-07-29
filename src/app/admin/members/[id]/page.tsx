import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import {
  createAdminNoteAction,
  pauseProfileAction,
  reviewProfileAction,
  suspendAccountAction,
} from "@/features/admin/actions";
import { requireRole } from "@/features/auth/guard";
import { getProfileForStaff } from "@/features/profile/repository";

export const metadata: Metadata = { title: "회원 상세 검수" };

const sectionLabels: Record<string, string> = {
  basic: "기본 프로필",
  lifestyle: "나의 일상",
  personality: "나의 성향",
  relationship: "연애관",
  preferences: "선호 조건",
  introduction: "소개문",
};

function formatValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join(", ");
  if (typeof value === "object" && value !== null) return JSON.stringify(value);
  return String(value ?? "");
}

export default async function AdminMemberDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ result?: string }>;
}) {
  const session = await requireRole(["operator", "admin"]);
  const parsedId = z.string().uuid().safeParse((await params).id);
  if (!parsedId.success) notFound();
  const profile = await getProfileForStaff(parsedId.data);
  if (!profile) notFound();
  const result = (await searchParams).result;
  const activeRevision = profile.revisions.find(
    (revision) => revision.revisionNumber === profile.activeRevisionNumber,
  );

  return (
    <>
      <header className="admin-heading member-detail-heading">
        <div>
          <p className="eyebrow">회원 상세</p>
          <h1>{profile.user.name}</h1>
          <p>{profile.user.email} · {profile.user.phoneNumber}</p>
        </div>
        <div>
          <span className={`status-pill status-${profile.status}`}>{profile.status}</span>
          <small>revision {profile.activeRevisionNumber}</small>
        </div>
      </header>
      {result ? <p className="form-message form-message-success">작업이 반영되었습니다. ({result})</p> : null}

      <section className="admin-panel account-facts">
        <h2>계정·등록 정보</h2>
        <dl>
          <div><dt>생년월일</dt><dd>{profile.user.birthDate}</dd></div>
          <div><dt>성별</dt><dd>{profile.user.gender}</dd></div>
          <div><dt>소개 희망 성별</dt><dd>{profile.user.desiredGender}</dd></div>
          <div><dt>활동 지역</dt><dd>{profile.user.activityRegion}</dd></div>
          <div><dt>계정 상태</dt><dd>{profile.user.accountStatus}</dd></div>
          <div><dt>휴대전화 인증</dt><dd>{profile.user.phoneNumberVerified ? "완료" : "미완료"}</dd></div>
        </dl>
      </section>

      <section className="admin-panel">
        <div className="panel-heading">
          <h2>비공개 사진</h2>
          <span>회원 본인과 운영자만 열람</span>
        </div>
        <div className="admin-photo-grid">
          {profile.photos.map((photo, index) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img alt={`${profile.user.name} 프로필 사진 ${index + 1}`} key={photo.id} src={`/api/profile/photos/${photo.id}`} />
          ))}
          {profile.photos.length === 0 ? <p className="empty-state">등록된 사진이 없습니다.</p> : null}
        </div>
      </section>

      <section className="admin-sections">
        {activeRevision?.sections.map((section) => (
          <article className="admin-panel answer-panel" key={section.section}>
            <div className="panel-heading">
              <h2>{sectionLabels[section.section] ?? section.section}</h2>
              <span>{section.visibility === "candidate_preview" ? "향후 소개 공개 후보" : "운영 검토 전용"}</span>
            </div>
            <dl>
              {Object.entries(section.payload).map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{formatValue(value)}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </section>

      {["submitted", "under_review"].includes(profile.status) ? (
        <section className="admin-panel review-form-panel">
          <h2>검수 결정</h2>
          <form action={reviewProfileAction}>
            <input name="profileId" type="hidden" value={profile.id} />
            <label className="field">
              <span>회원에게 전달할 안내</span>
              <textarea maxLength={2000} name="memberMessage" rows={5} />
              <small>수정 요청·거절 시 10자 이상 필수입니다. 내부 사유는 회원에게 노출되지 않습니다.</small>
            </label>
            <label className="field">
              <span>내부 검토 사유</span>
              <textarea maxLength={2000} name="internalReason" rows={4} />
            </label>
            <div className="review-actions">
              {profile.status === "submitted" ? (
                <button className="button button-secondary" name="decision" value="under_review">검수 시작</button>
              ) : null}
              <button className="button button-primary" name="decision" value="approved">승인</button>
              <button className="button button-secondary" name="decision" value="changes_requested">수정 요청</button>
              <button className="button button-danger" name="decision" value="rejected">거절</button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="admin-panel">
        <h2>내부 메모</h2>
        <form action={createAdminNoteAction}>
          <input name="profileId" type="hidden" value={profile.id} />
          <label className="field">
            <span>회원에게 공개되지 않는 운영 메모</span>
            <textarea maxLength={2000} name="body" required rows={4} />
          </label>
          <button className="button button-secondary">메모 추가</button>
        </form>
        <div className="note-list">
          {profile.notes.map((note) => (
            <article key={note.id}>
              <p>{note.body}</p>
              <time dateTime={note.createdAt.toISOString()}>{note.createdAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</time>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-panel">
        <h2>상태 이력</h2>
        <div className="review-history">
          {profile.reviews.map((review) => (
            <article key={review.id}>
              <strong>{review.decision}</strong>
              <p>회원 안내: {review.memberMessage || "없음"}</p>
              <p>내부 사유: {review.internalReason || "없음"}</p>
              <time dateTime={review.createdAt.toISOString()}>{review.createdAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</time>
            </article>
          ))}
        </div>
      </section>

      {profile.status === "approved" ? (
        <section className="admin-panel danger-panel">
          <h2>매칭 일시정지</h2>
          <form action={pauseProfileAction}>
            <input name="profileId" type="hidden" value={profile.id} />
            <label className="field"><span>운영 사유</span><input maxLength={500} minLength={1} name="reason" required /></label>
            <button className="button button-secondary">매칭 일시정지</button>
          </form>
        </section>
      ) : null}

      {session.user.role === "admin" && profile.user.accountStatus === "active" ? (
        <section className="admin-panel danger-panel">
          <h2>계정 이용 제한</h2>
          <p>로그인을 포함한 보호 영역 접근을 차단합니다. 이 작업은 감사 기록에 남습니다.</p>
          <form action={suspendAccountAction}>
            <input name="profileId" type="hidden" value={profile.id} />
            <input name="targetUserId" type="hidden" value={profile.user.id} />
            <label className="field"><span>제한 사유</span><input maxLength={500} minLength={5} name="reason" required /></label>
            <button className="button button-danger">계정 이용 제한</button>
          </form>
        </section>
      ) : null}
    </>
  );
}
