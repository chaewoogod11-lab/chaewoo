import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import {
  expireDueProposals,
  getOwnProposal,
} from "@/features/matching/repository";

export const metadata: Metadata = { title: "소개 결과" };

export default async function IntroductionResultPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(["member"]);
  const proposalId = z.string().uuid().safeParse((await params).id).data;
  if (!proposalId) notFound();
  await expireDueProposals();
  const proposal = await getOwnProposal(session.user.id, proposalId);
  if (!proposal) notFound();

  let title = "소개 의사를 전달했습니다";
  let body = "상대방도 프로필을 확인하고 있습니다.";
  if (proposal.status === "mutually_accepted") {
    title = "두 분 모두 소개를 원하셨어요";
    body =
      "연락처 공유 동의와 두 분의 개별 결제가 완료되면 연결할 수 있습니다.";
  } else if (["declined", "cancelled"].includes(proposal.status)) {
    title = "이번 소개는 최종적으로 연결되지 않았습니다";
    body = "더 잘 맞는 분이 발견되면 다시 알려드릴게요.";
  } else if (proposal.status === "expired") {
    title = "이번 소개의 확인 기간이 끝났습니다";
    body = "더 잘 맞는 분이 발견되면 다시 알려드릴게요.";
  } else if (proposal.ownResponse === "declined") {
    title = "회원님의 뜻을 전달했습니다";
    body = "다음 소개를 천천히 준비할게요.";
  }

  return (
    <section className="result-shell">
      <article className="result-card">
        <p className="eyebrow">소개 결과</p>
        <h1>{title}</h1>
        <p>{body}</p>
        <div className="privacy-explanation">
          <strong>응답 보호</strong>
          <p>누가 어떤 결정을 했는지 상대방에게 공개하지 않습니다. 이 단계에서는 연락처도 공개되지 않습니다.</p>
        </div>
        {proposal.status === "mutually_accepted" ? (
          <Link
            className="button button-primary"
            href={`/introductions/${proposalId}/connection`}
          >
            연결 절차 확인하기
          </Link>
        ) : (
          <Link className="button button-primary" href="/introductions">
            받은 소개로 돌아가기
          </Link>
        )}
      </article>
    </section>
  );
}
