import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import { addSupportMessageAction } from "@/features/support/actions";
import { getOwnSupportRequest } from "@/features/support/repository";

export const metadata: Metadata = { title: "지원 요청 상세" };

export default async function SupportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(["member"]);
  const requestId = z.string().uuid().safeParse((await params).id).data;
  if (!requestId) notFound();
  const data = await getOwnSupportRequest(session.user.id, requestId);
  if (!data) notFound();
  return (
    <section className="dashboard">
      <p className="eyebrow">지원 요청 · {data.request.status}</p>
      <h1>{data.request.subject}</h1>
      <div className="audit-list">
        {data.messages.map((message) => (
          <article key={message.id}>
            <div>
              <strong>
                {message.kind === "member_message" ? "회원님" : "지원팀"}
              </strong>
              <p>{message.body}</p>
            </div>
            <time dateTime={message.createdAt.toISOString()}>
              {message.createdAt.toLocaleString("ko-KR", {
                timeZone: "Asia/Seoul",
              })}
            </time>
          </article>
        ))}
      </div>
      {data.request.status !== "closed" ? (
        <form action={addSupportMessageAction} className="settings-card">
          <input name="requestId" type="hidden" value={data.request.id} />
          <label className="field">
            <span>추가 메시지</span>
            <textarea maxLength={5000} minLength={5} name="message" required rows={5} />
          </label>
          <button className="button button-primary" type="submit">
            메시지 보내기
          </button>
        </form>
      ) : null}
    </section>
  );
}
