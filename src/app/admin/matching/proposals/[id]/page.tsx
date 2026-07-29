import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { MemberSnapshot } from "@/components/matching/member-snapshot";
import { ageOnDate, currentDateInKorea } from "@/features/auth/validation";
import { requireRole } from "@/features/auth/guard";
import {
  cancelProposalAction,
  readyProposalAction,
  resetProposalAction,
  sendProposalAction,
  updateDraftProposalAction,
} from "@/features/matching/actions";
import { getProposalForStaff } from "@/features/matching/repository";
import { buildLimitedSnapshot } from "@/features/matching/snapshot";

export const metadata: Metadata = { title: "소개 제안 상세" };

const statusLabels: Record<string, string> = {
  draft: "초안",
  ready: "전송 준비",
  sent: "응답 대기",
  mutually_accepted: "상호 수락",
  declined: "연결되지 않음",
  expired: "만료",
  cancelled: "운영 취소",
};

export default async function ProposalDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ result?: string }>;
}) {
  const session = await requireRole(["operator", "admin"]);
  const proposalId = z.string().uuid().safeParse((await params).id).data;
  if (!proposalId) notFound();
  const data = await getProposalForStaff(proposalId);
  if (!data) notFound();
  const { proposal, a, b, audits } = data;
  const result = (await searchParams).result;
  const storedForA = proposal.snapshots.find((snapshot) => snapshot.recipientProfileId === a.profileId);
  const storedForB = proposal.snapshots.find((snapshot) => snapshot.recipientProfileId === b.profileId);
  const previewForA = storedForA?.payload ?? buildLimitedSnapshot(b, ageOnDate(b.birthDate, currentDateInKorea()));
  const previewForB = storedForB?.payload ?? buildLimitedSnapshot(a, ageOnDate(a.birthDate, currentDateInKorea()));
  const photosForA = storedForA
    ? storedForA.photos.map((photo) => `/api/profile/photos/${photo.photoId}`)
    : b.photoIds.map((id) => `/api/profile/photos/${id}`);
  const photosForB = storedForB
    ? storedForB.photos.map((photo) => `/api/profile/photos/${photo.photoId}`)
    : a.photoIds.map((id) => `/api/profile/photos/${id}`);
  const responseA = proposal.participants.find((participant) => participant.side === "a")?.response;
  const responseB = proposal.participants.find((participant) => participant.side === "b")?.response;

  return (
    <>
      <header className="admin-heading">
        <div><p className="eyebrow">제안 상세</p><h1>{a.legalName} × {b.legalName}</h1><p>전송 이후 아래 두 스냅샷은 원본 프로필이 바뀌어도 변하지 않습니다.</p></div>
        <span className={`status-pill proposal-${proposal.status}`}>{statusLabels[proposal.status] ?? proposal.status}</span>
      </header>
      {result ? <p className="form-message form-message-success">작업이 반영되었습니다. ({result})</p> : null}

      <section className="admin-panel account-facts">
        <h2>운영 상태</h2>
        <dl>
          <div><dt>회원 A 응답</dt><dd>{responseA ?? "없음"}</dd></div>
          <div><dt>회원 B 응답</dt><dd>{responseB ?? "없음"}</dd></div>
          <div><dt>전송 시각</dt><dd>{proposal.sentAt?.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) ?? "미전송"}</dd></div>
          <div><dt>만료 시각</dt><dd>{proposal.expiresAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</dd></div>
        </dl>
      </section>

      {proposal.status === "draft" ? (
        <section className="admin-panel proposal-compose">
          <h2>초안 수정</h2>
          <form action={updateDraftProposalAction}>
            <input name="proposalId" type="hidden" value={proposal.id} />
            <label className="field"><span>공유 내부 판단 근거</span><textarea defaultValue={proposal.internalRationale} maxLength={3000} minLength={20} name="internalRationale" required rows={5} /></label>
            <div className="member-comparison-grid">
              <label className="field"><span>{a.legalName}님에게 보여줄 이유</span><textarea defaultValue={proposal.memberAReason} maxLength={2000} minLength={120} name="memberAReason" required rows={9} /></label>
              <label className="field"><span>{b.legalName}님에게 보여줄 이유</span><textarea defaultValue={proposal.memberBReason} maxLength={2000} minLength={120} name="memberBReason" required rows={9} /></label>
            </div>
            <label className="field"><span>내부 메모</span><textarea defaultValue={proposal.internalNotes} maxLength={3000} name="internalNotes" rows={4} /></label>
            <button className="button button-secondary">수정 저장</button>
          </form>
        </section>
      ) : null}

      <section className="proposal-preview-grid">
        <div><p className="preview-label">{a.legalName}님이 보게 될 화면</p><MemberSnapshot photoUrls={photosForA} reason={storedForA?.memberFacingReason ?? proposal.memberAReason} snapshot={previewForA} /></div>
        <div><p className="preview-label">{b.legalName}님이 보게 될 화면</p><MemberSnapshot photoUrls={photosForB} reason={storedForB?.memberFacingReason ?? proposal.memberBReason} snapshot={previewForB} /></div>
      </section>

      <section className="admin-panel">
        <h2>운영 작업</h2>
        <div className="review-actions">
          {proposal.status === "draft" ? <form action={readyProposalAction}><input name="proposalId" type="hidden" value={proposal.id} /><button className="button button-primary">양쪽 미리보기 확인 완료</button></form> : null}
          {proposal.status === "ready" ? <form action={sendProposalAction}><input name="proposalId" type="hidden" value={proposal.id} /><button className="button button-primary">두 회원에게 전송</button></form> : null}
        </div>
        {["draft", "ready", "sent"].includes(proposal.status) ? (
          <form action={cancelProposalAction} className="inline-reason-form">
            <input name="proposalId" type="hidden" value={proposal.id} />
            <label className="field"><span>취소 사유</span><input maxLength={1000} minLength={10} name="reason" required /></label>
            <button className="button button-danger">운영 취소</button>
          </form>
        ) : null}
        {session.user.role === "admin" &&
        ["declined", "expired", "cancelled"].includes(proposal.status) ? (
          <form action={resetProposalAction} className="inline-reason-form">
            <input name="proposalId" type="hidden" value={proposal.id} />
            <label className="field"><span>관리자 응답 초기화 사유</span><input maxLength={1000} minLength={10} name="reason" required /></label>
            <button className="button button-secondary">관리자 권한으로 초기화</button>
          </form>
        ) : null}
      </section>

      <section className="admin-panel">
        <div className="panel-heading"><h2>감사 이력</h2><span>전환과 권한 작업 기록</span></div>
        <div className="audit-list">
          {audits.map((event) => (
            <article key={event.id}><div><strong>{event.action}</strong><span>{JSON.stringify(event.metadata)}</span></div><time>{event.createdAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</time></article>
          ))}
        </div>
      </section>
    </>
  );
}
