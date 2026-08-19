import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { MemberSnapshot } from "@/components/matching/member-snapshot";
import { getServerEnv } from "@/config/env";
import { recordAnalyticsEventSafely } from "@/features/analytics/repository";
import { requireRole } from "@/features/auth/guard";
import { respondToProposalAction } from "@/features/matching/actions";
import { getMatchingConfig } from "@/features/matching/config";
import {
  createProposalPhotoExpiry,
  signProposalPhotoToken,
} from "@/features/matching/photo-token";
import {
  expireDueProposals,
  getOwnProposal,
} from "@/features/matching/repository";

export const metadata: Metadata = { title: "소개 프로필" };

export default async function IntroductionDetailPage({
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
  await recordAnalyticsEventSafely({
    eventName: "introduction_viewed",
    userId: session.user.id,
    route: `/introductions/${proposalId}`,
    properties: { proposalId },
  });
  if (proposal.status !== "sent" || proposal.ownResponse !== "pending") {
    return (
      <section className="introductions-shell">
        <p className="eyebrow">소개 상태</p>
        <h1>회원님의 결정이 반영되어 있습니다</h1>
        <p className="lead">현재 결과를 안전하게 확인할 수 있습니다.</p>
        <a className="button button-primary" href={`/introductions/${proposal.id}/result`}>결과 확인</a>
      </section>
    );
  }
  const expires = createProposalPhotoExpiry(
    getMatchingConfig().PROPOSAL_PHOTO_URL_TTL_SECONDS,
  );
  const secret = getServerEnv().BETTER_AUTH_SECRET;
  const photoUrls = proposal.photos.map(({ photoId }) => {
    const signature = signProposalPhotoToken(
      { proposalId, photoId, userId: session.user.id, expires },
      secret,
    );
    return `/api/introductions/${proposalId}/photos/${photoId}?expires=${expires}&signature=${encodeURIComponent(signature)}`;
  });

  return (
    <section className="introductions-shell">
      <MemberSnapshot photoUrls={photoUrls} reason={proposal.reason} snapshot={proposal.snapshot} />
      <section className="decision-panel">
        <div>
          <h2>소개를 받아보시겠어요?</h2>
          <p>상대방에게 회원님의 결정 내용은 공개되지 않습니다. 응답은 한 번만 선택할 수 있습니다.</p>
          <p><strong>확인 기한</strong> {proposal.expiresAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</p>
        </div>
        <div className="decision-actions">
          <form action={respondToProposalAction}>
            <input name="proposalId" type="hidden" value={proposal.id} />
            <button className="button button-primary" name="response" value="accepted">소개받아 볼게요</button>
          </form>
          <form action={respondToProposalAction}>
            <input name="proposalId" type="hidden" value={proposal.id} />
            <button className="button button-secondary" name="response" value="declined">이번에는 괜찮습니다</button>
          </form>
        </div>
        <p className="privacy-note">이 화면은 회원님만 볼 수 있습니다. 연락처, 이메일, 정확한 주소는 아직 공개되지 않습니다.</p>
      </section>
    </section>
  );
}
