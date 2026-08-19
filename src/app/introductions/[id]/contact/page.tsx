import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ContactCopyButton } from "@/components/connection/contact-copy-button";
import { getServerEnv } from "@/config/env";
import { requireRole } from "@/features/auth/guard";
import { buildContactRequestMetadata } from "@/features/connection/contact";
import { getOwnContact } from "@/features/connection/repository";
import { blockIntroductionPairAction } from "@/features/safety/actions";

export const metadata: Metadata = { title: "연락처 확인" };

export default async function ContactRevealPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(["member"]);
  const proposalId = z.string().uuid().safeParse((await params).id).data;
  if (!proposalId) notFound();
  const env = getServerEnv();
  let contact:
    | Awaited<ReturnType<typeof getOwnContact>>
    | null = null;
  try {
    contact = await getOwnContact({
      actorUserId: session.user.id,
      proposalId,
      requestMetadata: buildContactRequestMetadata(await headers(), {
        serverSecret: env.BETTER_AUTH_SECRET,
        ...(env.AUTH_IP_HEADER
          ? { trustedIpHeader: env.AUTH_IP_HEADER }
          : {}),
      }),
    });
  } catch {
    notFound();
  }

  return (
    <section className="result-shell">
      <article className="result-card">
        <p className="eyebrow">연락처 연결 완료</p>
        <h1>{contact.displayName}님의 동의된 연락처</h1>
        <p className="contact-value">{contact.phoneNumber}</p>
        <p className="privacy-note">
          {contact.accessKind === "first_reveal"
            ? "첫 열람 시각이 보안 원장에 기록되었습니다."
            : "이번 재열람도 보안 원장에 기록되었습니다."}
        </p>
        <div className="privacy-explanation">
          <strong>서로를 존중해주세요</strong>
          <p>
            이 번호는 이 소개 연결을 위해서만 사용해주세요. 상대방의 동의
            없이 제3자에게 전달하거나 홍보·괴롭힘 등 다른 목적으로
            사용해서는 안 됩니다. 문제가 생기면 지원팀에 알려주세요.
          </p>
        </div>
        <ContactCopyButton phoneNumber={contact.phoneNumber} />
        <div className="settings-links">
          <Link href={`/introductions/${proposalId}/safety/report`}>
            안전 문제 신고
          </Link>
          <Link href="/feedback">소개 이후 피드백</Link>
          <Link href="/support/new">지원 요청</Link>
        </div>
        <form action={blockIntroductionPairAction}>
          <input name="proposalId" type="hidden" value={proposalId} />
          <button className="button button-secondary" type="submit">
            앞으로 다시 소개받지 않기
          </button>
        </form>
        <Link className="button button-secondary" href="/introductions">
          받은 소개로 돌아가기
        </Link>
      </article>
    </section>
  );
}
