import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import {
  addModerationCaseNoteAction,
  applySanctionAction,
  transitionModerationCaseAction,
} from "@/features/safety/actions";
import {
  createEvidenceAccessExpiry,
  signEvidenceAccess,
} from "@/features/safety/evidence";
import { getModerationCaseForStaff } from "@/features/safety/repository";

export const metadata: Metadata = { title: "안전 사건 상세" };

export default async function SafetyCasePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(["operator", "admin"]);
  const caseId = z.string().uuid().safeParse((await params).id).data;
  if (!caseId) notFound();
  let data;
  try {
    data = await getModerationCaseForStaff({
      actorUserId: session.user.id,
      actorRole: session.user.role,
      caseId,
    });
  } catch {
    notFound();
  }
  if (!data.report) notFound();
  const expiresAt = createEvidenceAccessExpiry();
  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">{data.case.severity} · {data.case.status}</p>
          <h1>안전 사건 검토</h1>
        </div>
      </header>
      <section className="admin-panel">
        <h2>회원이 제출한 사실</h2>
        <dl>
          <dt>유형</dt><dd>{data.report.category}</dd>
          <dt>설명</dt><dd>{data.report.description}</dd>
          <dt>상세</dt><dd><pre>{JSON.stringify(data.report.details, null, 2)}</pre></dd>
        </dl>
        <h3>보호된 증빙</h3>
        <ul>
          {data.evidence.map((item) => {
            const signature = signEvidenceAccess({
              evidenceId: item.id,
              viewerUserId: session.user.id,
              expiresAt,
            });
            return (
              <li key={item.id}>
                <a href={`/api/safety/evidence/${item.id}?expires=${expiresAt}&signature=${signature}`}>
                  {item.contentType} · {item.scanStatus}
                </a>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="admin-panel">
        <h2>상태 전환</h2>
        <form action={transitionModerationCaseAction} className="field-grid">
          <input name="caseId" type="hidden" value={caseId} />
          <label className="field">
            <span>다음 상태</span>
            <select name="toStatus">
              {["triaged", "awaiting_information", "under_review", "action_required", "resolved", "dismissed", "escalated", "reopened"].map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </label>
          <label className="field field-full">
            <span>전환 사유</span>
            <textarea minLength={10} name="note" required rows={4} />
          </label>
          <button className="button button-primary" type="submit">상태 변경</button>
        </form>
      </section>
      <section className="admin-panel">
        <h2>운영 메모 또는 회원 안내</h2>
        <form action={addModerationCaseNoteAction}>
          <input name="caseId" type="hidden" value={caseId} />
          <label className="field"><textarea minLength={5} name="note" required rows={4} /></label>
          <label className="checkbox-field">
            <input name="memberVisible" type="checkbox" />
            <span>신고한 회원에게 추가 정보 요청으로 공개</span>
          </label>
          <button className="button button-secondary" type="submit">기록 추가</button>
        </form>
      </section>
      {session.user.role === "admin" ? (
        <section className="admin-panel">
          <h2>관리자 제재</h2>
          <form action={applySanctionAction} className="field-grid">
            <input name="caseId" type="hidden" value={caseId} />
            <label className="field">
              <span>대상 사용자 ID</span>
              <input defaultValue={data.report.reportedUserId ?? ""} name="targetUserId" required />
            </label>
            <label className="field">
              <span>대상 프로필 ID</span>
              <input defaultValue={data.report.reportedProfileId} name="targetProfileId" required />
            </label>
            <label className="field">
              <span>조치</span>
              <select name="action">
                {["warning", "matching_pause", "temporary_suspension", "permanent_ban", "profile_changes_required", "payment_or_support_review", "no_action"].map((action) => (
                  <option key={action} value={action}>{action}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>종료 시각 (임시 조치)</span>
              <input name="expiresAt" type="datetime-local" />
            </label>
            <label className="field field-full">
              <span>근거</span>
              <textarea minLength={10} name="reason" required rows={4} />
            </label>
            <button className="button button-primary" type="submit">제재 적용</button>
          </form>
        </section>
      ) : null}
    </>
  );
}
