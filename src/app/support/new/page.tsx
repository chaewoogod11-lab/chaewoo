import type { Metadata } from "next";

import { requireRole } from "@/features/auth/guard";
import { createSupportRequestAction } from "@/features/support/actions";

export const metadata: Metadata = { title: "새 지원 요청" };

export default async function NewSupportPage() {
  await requireRole(["member"]);
  return (
    <section className="dashboard">
      <p className="eyebrow">지원 요청</p>
      <h1>어떤 도움이 필요한가요?</h1>
      <form action={createSupportRequestAction} className="settings-card">
        <label className="field">
          <span>문의 유형</span>
          <select name="category" required>
            <option value="payment_and_refund">결제·환불</option>
            <option value="contact_release">연락처 공개</option>
            <option value="profile_and_verification">프로필·인증</option>
            <option value="introduction_result">소개 진행</option>
            <option value="report_and_safety">신고·안전</option>
            <option value="privacy_and_deletion">개인정보·삭제</option>
            <option value="other">기타</option>
          </select>
        </label>
        <label className="field">
          <span>제목</span>
          <input maxLength={200} minLength={5} name="subject" required />
        </label>
        <label className="field">
          <span>내용</span>
          <textarea maxLength={5000} minLength={5} name="message" required rows={8} />
        </label>
        <button className="button button-primary" type="submit">
          안전하게 접수
        </button>
      </form>
    </section>
  );
}
