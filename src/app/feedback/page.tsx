import type { Metadata } from "next";
import Link from "next/link";

import { requireRole } from "@/features/auth/guard";
import { listOwnFeedbackRequests } from "@/features/feedback/repository";

export const metadata: Metadata = { title: "소개 이후 피드백" };

const checkpointLabels: Record<string, string> = {
  initial_conversation: "첫 대화",
  first_meeting: "첫 만남",
  relationship_outcome: "관계 진행",
};

export default async function FeedbackPage() {
  const session = await requireRole(["member"]);
  const requests = await listOwnFeedbackRequests(session.user.id);
  return (
    <section className="dashboard">
      <p className="eyebrow">비공개 피드백</p>
      <h1>소개 이후 경험을 알려주세요</h1>
      <p className="lead">
        답변은 상대방에게 공개되지 않으며, 운영 품질과 다음 소개 개선에만
        사용됩니다. 불편한 질문은 건너뛸 수 있습니다.
      </p>
      <div className="audit-list">
        {requests.length === 0 ? (
          <p className="empty-state">아직 예정된 피드백이 없습니다.</p>
        ) : (
          requests.map(({ request, due, revisionNumber }) => (
            <article key={request.id}>
              <div>
                <strong>{checkpointLabels[request.checkpoint]}</strong>
                <span>
                  {request.state === "completed"
                    ? `답변 완료 · 수정 ${revisionNumber ?? 1}판`
                    : request.state === "skipped"
                      ? "건너뜀"
                      : due
                        ? "답변 가능"
                        : "아직 예정 전"}
                </span>
              </div>
              {due ? (
                <Link
                  className="button button-secondary"
                  href={`/introductions/${request.proposalId}/feedback?request=${request.id}`}
                >
                  {request.state === "completed" ? "답변 수정" : "답변하기"}
                </Link>
              ) : (
                <time dateTime={request.dueAt.toISOString()}>
                  {request.dueAt.toLocaleDateString("ko-KR", {
                    timeZone: "Asia/Seoul",
                  })}
                </time>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
}
