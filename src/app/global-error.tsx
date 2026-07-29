"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ko">
      <body>
        <main className="result-shell" role="alert">
          <article className="result-card">
            <p className="eyebrow">서비스 오류</p>
            <h1>화면을 불러오지 못했어요.</h1>
            <p>
              결제나 프로필 상태를 임의로 변경하지 않았습니다. 잠시 뒤 다시
              확인해주세요.
            </p>
            <button
              className="button button-primary"
              onClick={reset}
              type="button"
            >
              다시 불러오기
            </button>
          </article>
        </main>
      </body>
    </html>
  );
}
