import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import { grantContactConsentAction } from "@/features/connection/actions";
import {
  CONTACT_CONSENT_TEXT,
  CONTACT_CONSENT_TEXT_VERSION,
} from "@/features/connection/contact";
import { getOwnConnectionByProposal } from "@/features/connection/repository";

export const metadata: Metadata = { title: "연락처 공유 동의" };

export default async function ContactConsentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(["member"]);
  const proposalId = z.string().uuid().safeParse((await params).id).data;
  if (!proposalId) notFound();
  const connection = await getOwnConnectionByProposal(
    session.user.id,
    proposalId,
  );
  if (!connection || connection.stage !== "consent_required") notFound();

  return (
    <section className="result-shell">
      <article className="result-card">
        <p className="eyebrow">연락처 공유 동의</p>
        <h1>어떤 정보를 공유할지 먼저 확인해주세요.</h1>
        <p>
          이 소개에서 공개할 연락처는 회원님의 인증된 휴대전화 번호
          <strong> {connection.maskedOwnPhone}</strong>입니다.
        </p>
        <div className="privacy-explanation">
          <strong>공개 시점</strong>
          <p>
            두 분 모두 이 동의를 완료하고 각자의 결제가 서버에서 확인된
            뒤에만 서로의 번호가 공개됩니다. 그전에는 전체 번호를
            상대방에게 전달하지 않습니다.
          </p>
        </div>
        <form action={grantContactConsentAction}>
          <input name="proposalId" type="hidden" value={proposalId} />
          <label className="checkbox-field consent-checkbox">
            <input name="affirm" type="checkbox" value="yes" />
            <span>{CONTACT_CONSENT_TEXT}</span>
          </label>
          <p className="privacy-note">
            동의 문구 버전: {CONTACT_CONSENT_TEXT_VERSION}. 결제를 시작하기
            전까지 철회할 수 있습니다.
          </p>
          <div className="decision-actions">
            <button className="button button-primary" type="submit">
              동의하고 계속하기
            </button>
            <Link
              className="button button-secondary"
              href={`/introductions/${proposalId}/connection`}
            >
              나중에 확인하기
            </Link>
          </div>
        </form>
      </article>
    </section>
  );
}
