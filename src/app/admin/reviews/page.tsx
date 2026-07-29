import type { Metadata } from "next";
import Link from "next/link";

import { listProfilesForStaff } from "@/features/profile/repository";

export const metadata: Metadata = { title: "검수 대기열" };

export default async function AdminReviewsPage() {
  const rows = await listProfilesForStaff({});
  const queue = rows.filter(({ profile }) =>
    ["submitted", "under_review"].includes(profile.status),
  );

  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">검수</p>
          <h1>검수 대기열</h1>
        </div>
        <span>{queue.length}건</span>
      </header>
      <div className="review-queue">
        {queue.map(({ profile, member }) => (
          <article key={profile.id}>
            <div>
              <span className={`status-pill status-${profile.status}`}>
                {profile.status === "submitted" ? "검수 대기" : "검수 중"}
              </span>
              <h2>{member.name}</h2>
              <p>{member.email} · 완성도 {profile.completionPercent}%</p>
            </div>
            <Link className="button button-secondary" href={`/admin/members/${profile.id}`}>
              프로필 검수
            </Link>
          </article>
        ))}
        {queue.length === 0 ? (
          <p className="empty-state">현재 검수를 기다리는 프로필이 없습니다.</p>
        ) : null}
      </div>
    </>
  );
}
