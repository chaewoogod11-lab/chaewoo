import type { Metadata } from "next";

import { requireRole } from "@/features/auth/guard";
import { retryOperationalJobAction } from "@/features/operations/actions";
import { getOperationalDashboard } from "@/features/operations/repository";

export const metadata: Metadata = { title: "운영 작업" };

export default async function OperationsPage() {
  const session = await requireRole(["operator", "admin"]);
  const dashboard = await getOperationalDashboard();
  return (
    <>
      <header className="admin-heading"><div><p className="eyebrow">운영 자동화</p><h1>예약 작업과 실패 대기열</h1></div></header>
      <div className="admin-stat-grid">
        {Object.entries(dashboard.counts).map(([status, count]) => (
          <article key={status}><span>{status}</span><strong>{count}</strong></article>
        ))}
      </div>
      <section className="admin-panel">
        <h2>실패·데드레터</h2>
        <div className="audit-list">
          {dashboard.failedJobs.map((job) => (
            <article key={job.id}>
              <div><strong>{job.type} · {job.status}</strong><span>{job.failureReason} · {job.attempts}/{job.maxAttempts}</span></div>
              {session.user.role === "admin" ? (
                <form action={retryOperationalJobAction}>
                  <input name="jobId" type="hidden" value={job.id} />
                  <input minLength={10} name="reason" placeholder="재시도 사유" required />
                  <button className="button button-secondary" type="submit">재시도</button>
                </form>
              ) : null}
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
