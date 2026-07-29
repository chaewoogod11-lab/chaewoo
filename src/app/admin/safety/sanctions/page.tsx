import type { Metadata } from "next";

import { requireRole } from "@/features/auth/guard";
import { reverseSanctionAction } from "@/features/safety/actions";
import { listSanctionsForStaff } from "@/features/safety/repository";

export const metadata: Metadata = { title: "회원 제재" };

export default async function SanctionsPage() {
  const session = await requireRole(["operator", "admin"]);
  const rows = await listSanctionsForStaff(session.user.role);
  return (
    <>
      <header className="admin-heading"><div><p className="eyebrow">정책 조치</p><h1>회원 제재 기록</h1></div></header>
      <div className="audit-list">
        {rows.map((row) => (
          <article key={row.id}>
            <div>
              <strong>{row.action} · {row.status}</strong>
              <span>{row.targetProfileId} · {row.reason}</span>
            </div>
            {session.user.role === "admin" && row.status === "active" ? (
              <form action={reverseSanctionAction}>
                <input name="sanctionId" type="hidden" value={row.id} />
                <input minLength={10} name="reason" placeholder="해제 사유" required />
                <button className="button button-secondary" type="submit">해제</button>
              </form>
            ) : null}
          </article>
        ))}
      </div>
    </>
  );
}
