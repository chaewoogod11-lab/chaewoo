import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { getProductConfig } from "@/config/product";
import { requireRole } from "@/features/auth/guard";
import { uploadReportEvidenceAction } from "@/features/safety/actions";
import {
  createEvidenceAccessExpiry,
  signEvidenceAccess,
} from "@/features/safety/evidence";
import { getOwnReport } from "@/features/safety/repository";

export const metadata: Metadata = { title: "신고 처리 상태" };

export default async function ReportStatusPage({
  params,
}: {
  params: Promise<{ id: string; reportId: string }>;
}) {
  const session = await requireRole(["member"]);
  const values = await params;
  const proposalId = z.string().uuid().safeParse(values.id).data;
  const reportId = z.string().uuid().safeParse(values.reportId).data;
  if (!proposalId || !reportId) notFound();
  const data = await getOwnReport({
    actorUserId: session.user.id,
    reportId,
  });
  if (!data || data.report.proposalId !== proposalId) notFound();
  const expiresAt = createEvidenceAccessExpiry();
  const evidenceUploadEnabled =
    getProductConfig().features.safetyEvidenceUpload;
  return (
    <section className="dashboard">
      <p className="eyebrow">안전 신고 · {data.case.status}</p>
      <h1>신고가 안전하게 접수되었습니다</h1>
      <p className="lead">
        신고 대상 회원에게 신고자나 원문을 공개하지 않습니다. 처리에 필요한
        경우 이 화면을 통해 추가 정보를 요청합니다.
      </p>
      <article className="settings-card">
        <h2>접수 내용</h2>
        <p>{data.report.description}</p>
        <small>{data.report.category}</small>
      </article>
      <section className="admin-panel">
        <h2>회원에게 공개되는 처리 기록</h2>
        <div className="audit-list">
          {data.events.map((event) => (
            <article key={event.id}>
              <div>
                <strong>{event.eventType}</strong>
                <p>{event.message}</p>
              </div>
              <time>{event.createdAt.toLocaleString("ko-KR")}</time>
            </article>
          ))}
        </div>
      </section>
      <section className="settings-card">
        <h2>증빙 파일</h2>
        <p className="privacy-note">
          JPEG, PNG, PDF만 허용합니다. 이미지 위치·설명 메타데이터는
          제거되며 파일은 공개 URL이 아닌 보호된 전달 경로로 제공됩니다.
        </p>
        {evidenceUploadEnabled ? (
        <form action={uploadReportEvidenceAction}>
          <input name="reportId" type="hidden" value={reportId} />
          <input name="proposalId" type="hidden" value={proposalId} />
          <label className="field">
            <span>파일 선택</span>
            <input
              accept="image/jpeg,image/png,application/pdf"
              name="evidence"
              required
              type="file"
            />
          </label>
          <button className="button button-secondary" type="submit">
            증빙 추가
          </button>
        </form>
        ) : (
          <p className="form-message" role="status">
            증빙 파일 업로드는 현재 준비 중입니다. 신고 내용은 정상적으로
            접수되며 지원팀이 필요한 경우 별도로 안내합니다.
          </p>
        )}
        <ul>
          {data.evidence.map((item) => {
            const signature = signEvidenceAccess({
              evidenceId: item.id,
              viewerUserId: session.user.id,
              expiresAt,
            });
            return (
              <li key={item.id}>
                <a
                  href={`/api/safety/evidence/${item.id}?expires=${expiresAt}&signature=${signature}`}
                >
                  {item.contentType} · {Math.ceil(item.byteSize / 1024)}KB
                </a>
              </li>
            );
          })}
        </ul>
      </section>
    </section>
  );
}
