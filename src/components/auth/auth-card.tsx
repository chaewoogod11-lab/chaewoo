export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="auth-shell">
      <aside className="auth-context">
        <p className="eyebrow">Private by design</p>
        <p className="auth-context-title">공개 탐색 없이,<br />필요한 순간에만.</p>
        <p>
          프로필과 사진은 공개 목록에 올라가지 않습니다. 인증과 검수를 거쳐
          소개가 필요한 범위에서만 안전하게 사용합니다.
        </p>
        <span>01 — 인증 &nbsp; 02 — 프로필 &nbsp; 03 — 비공개 소개</span>
      </aside>
      <div className="auth-card">
        <p className="eyebrow">계정 확인</p>
        <h1>{title}</h1>
        <p className="lead">{description}</p>
        {children}
      </div>
    </section>
  );
}
