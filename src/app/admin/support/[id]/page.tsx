import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/features/auth/guard";
import { addStaffSupportMessageAction } from "@/features/support/actions";
import { getSupportRequestForStaff } from "@/features/support/repository";

export const metadata: Metadata = { title: "지원 요청 처리" };

export default async function AdminSupportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(["operator", "admin"]);
  const id = z.string().uuid().safeParse((await params).id).data;
  if (!id) notFound();
  const data = await getSupportRequestForStaff(session.user.role, id);
  if (!data) notFound();
  return (
    <>
      <header className="admin-heading"><div><p className="eyebrow">{data.request.status}</p><h1>{data.request.subject}</h1></div></header>
      <div className="audit-list">
        {data.messages.map((message) => (
          <article key={message.id}>
            <div><strong>{message.kind}</strong><p>{message.body}</p></div>
            <time>{message.createdAt.toLocaleString("ko-KR")}</time>
          </article>
        ))}
      </div>
      <section className="admin-panel">
        <form action={addStaffSupportMessageAction} className="field-grid">
          <input name="requestId" type="hidden" value={id} />
          <label className="field field-full"><span>답변 또는 내부 메모</span><textarea minLength={5} name="message" required rows={5} /></label>
          <label className="field"><span>다음 상태</span><select name="nextStatus">{["submitted", "in_review", "waiting_for_member", "resolved", "closed"].map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
          <label className="checkbox-field"><input name="internal" type="checkbox" /><span>회원에게 보이지 않는 내부 메모</span></label>
          <button className="button button-primary" type="submit">저장</button>
        </form>
      </section>
    </>
  );
}
