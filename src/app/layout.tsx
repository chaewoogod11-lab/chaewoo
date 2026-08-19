import type { Metadata } from "next";
import Link from "next/link";

import { getProductConfig } from "@/config/product";

import "./globals.css";

export function generateMetadata(): Metadata {
  const product = getProductConfig();
  return {
    title: {
      default: product.branding.serviceName,
      template: `%s | ${product.branding.serviceName}`,
    },
    description: product.branding.supportingHeadline,
    robots: {
      index: false,
      follow: false,
    },
  };
}

export const dynamic = "force-dynamic";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const product = getProductConfig();
  const environmentLabel =
    product.environment === "development"
      ? "개발 환경"
      : product.environment === "staging"
        ? "스테이징 환경"
        : null;
  return (
    <html lang="ko">
      <body>
        <a className="skip-link" href="#main-content">
          본문으로 바로가기
        </a>
        <header className="site-header">
          <div className="brand-lockup">
            <Link className="brand" href="/">
              {product.branding.serviceName}
            </Link>
            <span aria-hidden="true">Private introductions</span>
          </div>
          {environmentLabel ? <span className="environment-badge">{environmentLabel}</span> : null}
          <nav className="desktop-nav" aria-label="주요 메뉴">
            <Link href="/#how-it-works">이용 방법</Link>
            <Link href="/#difference">차이</Link>
            <Link href="/#safety">안전</Link>
            <Link href="/#faq">FAQ</Link>
            {product.features.founderDemo ? <Link href="/dev/demo">데모</Link> : null}
            <Link href="/login">로그인</Link>
            <Link className="nav-primary" href="/signup">{product.branding.primaryCta}</Link>
          </nav>
          <details className="mobile-menu">
            <summary aria-label="메뉴 열기">메뉴</summary>
            <nav aria-label="모바일 메뉴">
              <Link href="/#how-it-works">이용 방법</Link>
              <Link href="/#difference">서비스의 차이</Link>
              <Link href="/#safety">개인정보와 안전</Link>
              <Link href="/#faq">자주 묻는 질문</Link>
              {product.features.founderDemo ? <Link href="/dev/demo">데모 센터</Link> : null}
              <Link href="/login">로그인</Link>
              <Link className="nav-primary" href="/signup">{product.branding.primaryCta}</Link>
            </nav>
          </details>
        </header>
        <main id="main-content">{children}</main>
        <footer className="site-footer">
          <div className="footer-brand">
            <strong>{product.branding.serviceName}</strong>
            <p>Private introductions,<br />thoughtfully selected.</p>
          </div>
          <p className="footer-statement">사람을 넘기지 않고,<br />한 사람을 소개합니다.</p>
          <nav aria-label="하단 메뉴">
            <Link href="/#how-it-works">이용 방법</Link>
            <Link href="/#safety">안전</Link>
            <Link href="/privacy">개인정보 안내</Link>
            <Link href="/terms">이용약관</Link>
          </nav>
          <small>© 2026 {product.branding.serviceName}. Private by default.</small>
        </footer>
      </body>
    </html>
  );
}
