import type { Metadata } from "next";
import Link from "next/link";

import {
  PROFILE_STATUSES,
  type ProfileStatus,
} from "@/features/profile/constants";
import { listProfilesForStaff } from "@/features/profile/repository";

export const metadata: Metadata = { title: "회원 프로필" };

const statusLabels: Record<ProfileStatus, string> = {
  draft: "작성 중",
  submitted: "제출됨",
  under_review: "검수 중",
  changes_requested: "수정 요청",
  approved: "승인",
  rejected: "거절",
  paused: "일시정지",
};

export default async function AdminMembersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; query?: string }>;
}) {
  const params = await searchParams;
  const status = PROFILE_STATUSES.includes(params.status as ProfileStatus)
    ? (params.status as ProfileStatus)
    : undefined;
  const query = params.query?.trim().slice(0, 100);
  const rows = await listProfilesForStaff({
    ...(status ? { status } : {}),
    ...(query ? { query } : {}),
  });

  return (
    <>
      <header className="admin-heading">
        <div>
          <p className="eyebrow">회원 관리</p>
          <h1>회원 프로필</h1>
        </div>
      </header>
      <form className="admin-filters">
        <label>
          <span>이름 또는 이메일</span>
          <input defaultValue={query} maxLength={100} name="query" />
        </label>
        <label>
          <span>프로필 상태</span>
          <select defaultValue={status ?? ""} name="status">
            <option value="">전체</option>
            {PROFILE_STATUSES.map((value) => (
              <option key={value} value={value}>
                {statusLabels[value]}
              </option>
            ))}
          </select>
        </label>
        <button className="button button-primary">검색</button>
      </form>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>회원</th>
              <th>상태</th>
              <th>완성도</th>
              <th>계정</th>
              <th>최근 수정</th>
              <th><span className="sr-only">상세</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ profile, member }) => (
              <tr key={profile.id}>
                <td>
                  <strong>{member.name}</strong>
                  <small>{member.email}</small>
                </td>
                <td><span className={`status-pill status-${profile.status}`}>{statusLabels[profile.status as ProfileStatus]}</span></td>
                <td>{profile.completionPercent}%</td>
                <td>{member.accountStatus}</td>
                <td>{profile.updatedAt.toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })}</td>
                <td><Link href={`/admin/members/${profile.id}`}>열기</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? <p className="empty-state">조건에 맞는 회원이 없습니다.</p> : null}
      </div>
    </>
  );
}
