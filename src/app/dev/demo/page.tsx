import type { Metadata } from "next";
import Link from "next/link";

import { DemoLoginButtons } from "@/components/demo/demo-login-buttons";
import {
  DEMO_ACCOUNTS,
  DEMO_SCENARIOS,
  DEMO_SHARED_PASSWORD,
} from "@/features/demo/accounts";
import { requireDemoAccess } from "@/features/demo/access";
import { getFounderDemoStatus } from "@/features/demo/repository";

export const metadata: Metadata = { title: "창업자 데모 센터" };

export default async function FounderDemoPage() {
  const access = requireDemoAccess();
  const status = await getFounderDemoStatus();
  return (
    <section className="dev-shell">
      <header className="dev-heading">
        <div>
          <p className="eyebrow">개발 전용 · 모든 정보는 가상 데이터</p>
          <h1>창업자 데모 센터</h1>
          <p>
            실제 인증·권한·상태 전이를 그대로 사용합니다. 아래 도구는 승인된
            로컬 데모 DB에서만 열립니다.
          </p>
        </div>
        <span className="environment-badge">개발 환경</span>
      </header>

      <div className="admin-stat-grid">
        <article><span>데이터베이스</span><strong>{status.databaseHealthy ? "정상" : "확인 필요"}</strong></article>
        <article><span>데모 모드</span><strong>{status.demoEnabled ? "활성" : "비활성"}</strong></article>
        <article><span>결제 제공자</span><strong>{status.paymentProvider}</strong></article>
        <article><span>비공개 저장소</span><strong>{status.privateStorageDriver}</strong></article>
      </div>

      <section className="admin-panel">
        <div className="panel-heading">
          <h2>가상 계정으로 정상 로그인</h2>
          <span>{status.seededAccountCount}/{status.expectedAccountCount}개 확인</span>
        </div>
        <p className="privacy-note">
          로그인 버튼은 Better Auth의 일반 이메일 로그인을 사용합니다. 이후
          화면의 역할 검사는 운영 환경과 동일합니다.
        </p>
        <DemoLoginButtons
          accounts={DEMO_ACCOUNTS}
          password={DEMO_SHARED_PASSWORD}
        />
      </section>

      <section className="admin-panel">
        <div className="panel-heading">
          <h2>현재 가상 시나리오</h2>
          <span>각 링크를 열기 전 표시된 계정으로 로그인하세요</span>
        </div>
        <div className="demo-scenario-grid">
          {DEMO_SCENARIOS.map((scenario) => (
            <article key={`${scenario.group}:${scenario.label}`}>
              <span>{scenario.group}</span>
              <strong>{scenario.label}</strong>
              <small>{scenario.account}</small>
              <Link href={scenario.route}>화면 열기</Link>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-panel">
        <h2>최근 개발용 OTP</h2>
        <p className="privacy-note">
          실제 SMS가 아닙니다. 신규 가입 테스트에서 생성된 가상 인증번호만
          표시하며 5분 뒤 만료됩니다.
        </p>
        <div className="audit-list">
          {status.latestOtps.length === 0 ? (
            <p className="empty-state">아직 생성된 가상 OTP가 없습니다.</p>
          ) : (
            status.latestOtps.map((otp) => (
              <article key={otp.id}>
                <div>
                  <strong>끝자리 {otp.phoneLastFour} · {otp.code}</strong>
                  <span>{otp.purpose}</span>
                </div>
                <time dateTime={otp.expiresAt.toISOString()}>
                  {otp.expiresAt.toLocaleTimeString("ko-KR", {
                    timeZone: "Asia/Seoul",
                  })} 만료
                </time>
              </article>
            ))
          )}
        </div>
      </section>

      <section className="admin-panel">
        <h2>반복 실행</h2>
        <pre className="command-block">{`DEMO_RESET_CONFIRMATION=RESET_${access.databaseName.toUpperCase()} pnpm demo:reset
pnpm demo:status
pnpm demo:verify
pnpm dev`}</pre>
        <p className="privacy-note">
          대상 DB: {access.databaseName}. 초기화는 이 정확한 로컬 데모 DB
          이외에는 거부됩니다.
        </p>
        <div className="settings-links">
          <Link href="/dev/review">제품 검토 메모</Link>
          <Link href="/dev/analytics">분석 이벤트 보기</Link>
          <Link href="/admin/operations">운영 상태 보기</Link>
        </div>
      </section>
    </section>
  );
}
