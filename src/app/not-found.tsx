import Link from "next/link";

export default function NotFoundPage() {
  return (
    <section className="result-shell">
      <article className="result-card">
        <p className="eyebrow">페이지를 찾을 수 없습니다</p>
        <h1>접근할 수 없는 화면이에요.</h1>
        <p>
          주소가 바뀌었거나, 현재 계정에서 볼 수 없는 비공개 정보일 수
          있습니다.
        </p>
        <Link className="button button-primary" href="/">
          처음으로 돌아가기
        </Link>
      </article>
    </section>
  );
}
