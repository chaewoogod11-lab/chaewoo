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
          <Link className="brand" href="/">
            {product.branding.serviceName}
          </Link>
          {environmentLabel ? (
            <span className="environment-badge">{environmentLabel}</span>
          ) : null}
          <nav aria-label="주요 메뉴">
            {product.features.founderDemo ? (
              <Link href="/dev/demo">데모 센터</Link>
            ) : null}
            <Link href="/login">로그인</Link>
            <Link className="nav-primary" href="/signup">
              {product.branding.primaryCta}
            </Link>
          </nav>
        </header>
        <main id="main-content">{children}</main>
        <footer className="site-footer">
          <div>
            <strong>{product.branding.serviceName}</strong>
            <p>더 많은 프로필보다, 소개할 이유가 있는 한 사람.</p>
          </div>
          <nav aria-label="하단 메뉴">
            <Link href="/privacy">개인정보 안내</Link>
            <Link href="/terms">이용약관</Link>
          </nav>
        </footer>
      </body>
    </html>
  );
}
