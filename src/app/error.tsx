"use client";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="result-shell" role="alert">
      <article className="result-card">
        <p className="eyebrow">잠시 문제가 생겼습니다</p>
        <h1>요청을 안전하게 마치지 못했어요.</h1>
        <p>
          입력한 내용을 다시 확인하거나 잠시 뒤 재시도해주세요. 같은 문제가
          계속되면 운영팀에 문의해주세요.
        </p>
        <button className="button button-primary" onClick={reset} type="button">
          다시 시도하기
        </button>
      </article>
    </section>
  );
}
