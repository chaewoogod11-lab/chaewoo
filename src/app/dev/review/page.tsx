import type { Metadata } from "next";

import {
  createFounderReviewAction,
  updateFounderReviewStatusAction,
} from "@/features/founder-review/actions";
import { listFounderReviewItems } from "@/features/founder-review/repository";
import {
  founderReviewCategories,
  founderReviewCategoryLabels,
} from "@/features/founder-review/validation";
import { requireRole } from "@/features/auth/guard";
import { requireDemoAccess } from "@/features/demo/access";

export const metadata: Metadata = { title: "창업자 제품 검토" };

export default async function FounderReviewPage() {
  requireDemoAccess();
  await requireRole(["admin"]);
  const items = await listFounderReviewItems();
  return (
    <section className="dev-shell">
      <header className="dev-heading">
        <div>
          <p className="eyebrow">개발 전용</p>
          <h1>제품 검토 메모</h1>
          <p>제품 상태를 바꾸지 않는 독립적인 창업자 메모입니다.</p>
        </div>
        <a className="button button-secondary" href="/api/dev/review/export">
          Markdown 내려받기
        </a>
      </header>
      <section className="admin-panel">
        <h2>새 메모</h2>
        <form action={createFounderReviewAction} className="review-note-form">
          <label className="field"><span>페이지 또는 경로</span><input name="route" placeholder="/introductions" required /></label>
          <label className="field"><span>테스트 역할</span><select name="role" required><option value="public">공개 화면</option><option value="member">회원</option><option value="operator">운영자</option><option value="admin">관리자</option></select></label>
          <label className="field"><span>시나리오</span><input name="scenario" required /></label>
          <label className="field"><span>분류</span><select name="category" required>{founderReviewCategories.map((category) => <option key={category} value={category}>{founderReviewCategoryLabels[category]}</option>)}</select></label>
          <label className="field"><span>우선순위</span><select name="priority" required><option value="critical">긴급</option><option value="high">높음</option><option value="medium">보통</option><option value="low">낮음</option></select></label>
          <label className="field field-full"><span>관찰한 점</span><textarea name="observation" required rows={5} /></label>
          <label className="field field-full"><span>원하는 변경</span><textarea name="desiredChange" rows={4} /></label>
          <label className="field field-full"><span>스크린샷 참고 텍스트</span><input name="screenshotReference" /></label>
          <button className="button button-primary" type="submit">검토 메모 저장</button>
        </form>
      </section>
      <section className="admin-panel">
        <h2>저장된 메모</h2>
        <div className="review-queue">
          {items.length === 0 ? <p className="empty-state">아직 메모가 없습니다.</p> : items.map((item) => (
            <article key={item.id}>
              <div>
                <span className="status-pill">{item.priority}</span>
                <h2>{founderReviewCategoryLabels[item.category as keyof typeof founderReviewCategoryLabels]} · {item.route}</h2>
                <p>{item.observation}</p>
                <small>{item.role} · {item.scenario} · {item.status}</small>
              </div>
              <form action={updateFounderReviewStatusAction}>
                <input name="id" type="hidden" value={item.id} />
                <label className="field"><span>상태</span><select defaultValue={item.status} name="status"><option value="open">검토 중</option><option value="decided">결정됨</option><option value="implemented">반영됨</option><option value="deferred">보류</option></select></label>
                <button className="button button-secondary" type="submit">상태 저장</button>
              </form>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}
