import type { Metadata } from "next";
import Link from "next/link";

import { APP_NAME } from "@/config/constants";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: APP_NAME,
    template: `%s | ${APP_NAME}`,
  },
  description:
    "프로필과 성향을 검토해 소개할 이유가 있는 한 사람을 연결합니다.",
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = "force-dynamic";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>
        <header className="site-header">
          <Link className="brand" href="/">
            {APP_NAME}
          </Link>
          <nav aria-label="주요 메뉴">
            <Link href="/login">로그인</Link>
            <Link className="nav-primary" href="/signup">
              프로필 등록하기
            </Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <div>
            <strong>{APP_NAME}</strong>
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
