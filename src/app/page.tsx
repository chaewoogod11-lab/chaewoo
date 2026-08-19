import { TrackedCta } from "@/components/analytics/tracked-cta";
import { EditorialIntro } from "@/components/ui/primitives";
import { getProductConfig } from "@/config/product";

const processSteps = [
  {
    number: "01",
    title: "나를 충분히 알려주세요",
    body: "일상, 성향, 관계에서 중요하게 생각하는 것을 일곱 단계의 비공개 프로필에 담습니다.",
    detail: "저장하고 이어 쓰기 · 사진 비공개 보관",
  },
  {
    number: "02",
    title: "운영자가 직접 읽습니다",
    body: "사진과 답변을 확인하고, 더 설명이 필요한 부분은 공개 전에 먼저 요청합니다.",
    detail: "휴대전화 인증 · 프로필 검수",
  },
  {
    number: "03",
    title: "소개할 이유를 찾습니다",
    body: "조건의 교집합만이 아니라 서로의 생활 방식과 관계 기대를 양방향으로 살핍니다.",
    detail: "사람의 판단 · 투명한 기준",
  },
  {
    number: "04",
    title: "각자 조용히 결정합니다",
    body: "왜 이 사람을 소개하는지 읽고 수락하거나 거절합니다. 상대의 결정은 서로에게 공개되지 않습니다.",
    detail: "독립적인 결정 · 제안별 기한 안내",
  },
  {
    number: "05",
    title: "모든 조건 뒤에 연결됩니다",
    body: "두 사람의 수락, 연락처 공개 동의, 각자의 결제가 모두 확인된 뒤에만 연락처를 엽니다.",
    detail: "명시적 동의 · 서버 검증",
  },
] as const;

const faqs = [
  [
    "가입하면 바로 다른 회원을 볼 수 있나요?",
    "아니요. 사람을 검색하거나 넘겨보는 서비스가 아닙니다. 프로필 검수를 마친 뒤, 소개할 이유가 충분한 사람이 있을 때만 비공개로 안내합니다.",
  ],
  [
    "제 프로필과 사진은 누가 볼 수 있나요?",
    "작성 중인 정보는 회원 본인과 권한이 있는 운영자만 확인합니다. 소개가 전송될 때에도 상대에게 필요한 항목과 승인된 사진만 별도 스냅샷으로 전달합니다.",
  ],
  [
    "거절하면 상대방이 알 수 있나요?",
    "아니요. 각자의 결정은 독립적으로 보관됩니다. 소개가 이어지지 않을 때에는 누가 거절했거나 아직 응답하지 않았는지 밝히지 않습니다.",
  ],
  [
    "결제는 언제 하나요?",
    "두 분 모두 소개를 원하고 연락처 공개에 각각 동의한 뒤에만 각자의 결제가 열립니다. 양쪽 결제가 서버에서 확인되기 전에는 연락처가 공개되지 않습니다.",
  ],
  [
    "한 사람만 결제하면 어떻게 되나요?",
    "결제 기한 안에 양쪽 결제가 완료되지 않으면 연결은 닫히고, 한 분만 결제한 경우 정책에 따라 자동 환불 절차를 시작합니다. 누가 결제하지 않았는지는 공개하지 않습니다.",
  ],
  [
    "문제가 생기면 신고하거나 차단할 수 있나요?",
    "소개 이후에도 신고, 차단, 지원 요청을 이용할 수 있습니다. 운영자가 비공개로 확인하며 필요한 조치와 처리 상태를 안내합니다.",
  ],
  [
    "계정과 데이터는 삭제할 수 있나요?",
    "설정에서 삭제를 요청할 수 있습니다. 법적 보존 의무가 있는 금융·감사 기록을 제외한 대상 데이터는 안내된 유예 기간과 정책에 따라 처리합니다.",
  ],
] as const;

export default function HomePage() {
  const product = getProductConfig();

  return (
    <>
      <section className="landing-hero">
        <div className="hero-copy-block">
          <p className="eyebrow">Private introductions, thoughtfully selected.</p>
          <h1>
            사람을 넘기지 않고,
            <span>한 사람을<br />소개합니다.</span>
          </h1>
          <p className="hero-config-line">{product.branding.mainHeadline}</p>
          <p className="hero-copy">{product.branding.supportingHeadline}</p>
          <div className="hero-actions">
            <TrackedCta className="button button-primary" placement="hero">
              {product.branding.primaryCta}
            </TrackedCta>
            <a className="text-link" href="#how-it-works">과정 살펴보기 <span aria-hidden="true">↘</span></a>
          </div>
          <p className="hero-note">
            프로필은 공개되지 않습니다. 회원가입과 등록은 무료이며, 두 분 모두
            소개와 연락처 공개에 동의한 뒤에만 각자 {product.branding.feeDisplayText}을 결제합니다.
          </p>
        </div>

        <div className="hero-product" aria-label="비공개 소개 화면 예시">
          <div className="product-window-bar">
            <span>PRIVATE INTRODUCTION</span>
            <span>01 / 01</span>
          </div>
          <div className="product-window-body">
            <p className="preview-label">회원님께 이분을 소개하고 싶어요</p>
            <p className="product-window-title">서로의 속도를 존중하는<br />두 사람이라고 생각했습니다.</p>
            <div className="product-reason">
              <span>소개할 이유</span>
              <p>조용한 주말과 꾸준한 대화를 좋아하고, 관계를 천천히 알아가고 싶다는 기대가 닮았습니다.</p>
            </div>
            <div className="product-values" aria-label="공통 가치 예시">
              <span>일상의 리듬</span><span>대화의 방식</span><span>관계의 속도</span>
            </div>
            <div className="product-boundary">
              <span aria-hidden="true">○</span>
              <p><strong>결정은 각자 비공개로</strong><br />연락처는 동의와 결제 뒤에만 공개됩니다.</p>
            </div>
          </div>
        </div>
        <p className="hero-index" aria-hidden="true">01 / INTRODUCTION</p>
      </section>

      <section className="positioning-strip" id="difference" aria-label="서비스 원칙">
        <p>공개 프로필 탐색 없이</p>
        <p>끝없는 스와이프 없이</p>
        <p>알고리즘의 단독 결정 없이</p>
        <p>필요 전 연락처 공개 없이</p>
      </section>

      <section className="landing-section process-section" id="how-it-works">
        <EditorialIntro
          label="The private process"
          title={<>소개는 한 번에 한 사람,<br />과정은 다섯 번의 확인.</>}
          description="빠르게 많이 보여주기보다, 필요한 정보를 알맞은 순간에만 엽니다."
        />
        <div className="process-list">
          {processSteps.map((step) => (
            <article key={step.number}>
              <span className="process-number">{step.number}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
              <small>{step.detail}</small>
            </article>
          ))}
        </div>
      </section>

      <section className="proposal-story">
        <div className="proposal-story-copy">
          <p className="eyebrow">A considered proposal</p>
          <h2>점수보다 먼저,<br />소개할 이유를 읽습니다.</h2>
          <p>
            운영자는 두 사람의 사실, 선호, 차이를 나란히 검토합니다. 회원에게는
            과학적인 척하는 퍼센트가 아니라 이 소개를 제안한 구체적인 이유를 전달합니다.
          </p>
          <ul>
            <li>두 방향의 필수 조건 확인</li>
            <li>함께 기대할 수 있는 점과 다른 점</li>
            <li>상대에게 공개할 항목의 최종 미리보기</li>
          </ul>
        </div>
        <div className="proposal-demo" aria-label="소개 제안 구성 예시">
          <div className="proposal-demo-header"><span>화면 예시 · 가상 정보</span><span>{product.introduction.expirationHours}H</span></div>
          <div className="proposal-demo-portrait" aria-hidden="true"><span>PRIVATE<br />PHOTO</span></div>
          <div className="proposal-demo-profile">
            <small>LIMITED PROFILE</small>
            <p>서울 · 20대 후반<br />기획 분야 · 비흡연</p>
          </div>
          <blockquote>“서로에게 집중하는 대화와 각자의 시간을 함께 중요하게 생각합니다.”</blockquote>
          <div className="proposal-demo-actions"><span>소개받아 볼게요</span><span>이번에는 괜찮습니다</span></div>
        </div>
      </section>

      <section className="landing-section safety-section" id="safety">
        <EditorialIntro
          label="Privacy is the product"
          title={<>보호 장치가 아니라,<br />소개 방식 그 자체입니다.</>}
        />
        <div className="safety-ledger">
          <article><span>01</span><h3>비공개 프로필</h3><p>일반 회원이 검색할 수 없고, 승인된 운영 범위 안에서만 확인합니다.</p></article>
          <article><span>02</span><h3>보호된 사진</h3><p>공개 URL로 바꾸지 않으며, 권한과 만료 시간이 확인된 요청에만 전달합니다.</p></article>
          <article><span>03</span><h3>독립적인 결정</h3><p>한 사람의 수락·거절·결제 시도는 다른 사람에게 세부적으로 노출되지 않습니다.</p></article>
          <article><span>04</span><h3>명시적인 동의</h3><p>소개별 연락처 공개 동의와 양쪽 결제가 모두 확인된 뒤에만 번호를 엽니다.</p></article>
          <article><span>05</span><h3>사람의 운영</h3><p>검수, 제안, 신고와 지원을 담당자가 살피고 중요한 조치는 감사 기록에 남깁니다.</p></article>
          <article><span>06</span><h3>이후의 안전</h3><p>연결 후에도 신고·차단·지원 요청과 단계별 비공개 피드백을 이용할 수 있습니다.</p></article>
        </div>
      </section>

      <section className="payment-story" id="payment">
        <div className="payment-heading">
          <p className="eyebrow">Transparent by sequence</p>
          <h2>결제는 소개의 시작이 아니라,<br />서로의 의사가 확인된 다음입니다.</h2>
        </div>
        <div className="payment-sequence">
          <article><span>01</span><strong>두 사람 모두 수락</strong><p>상대의 개별 결정은 보이지 않습니다.</p></article>
          <article><span>02</span><strong>연락처 공개 동의</strong><p>공유될 번호를 가린 형태로 먼저 확인합니다.</p></article>
          <article><span>03</span><strong>각자 {product.branding.feeDisplayText}</strong><p>저장된 금액과 결제 결과를 서버에서 검증합니다.</p></article>
          <article><span>04</span><strong>연락처 공개</strong><p>양쪽 결제가 모두 확인된 뒤 서로에게만 공개합니다.</p></article>
        </div>
        <p className="payment-policy-note">
          결제 기한은 동의 완료 후 {product.payments.deadlineHours}시간입니다. 한 사람만 결제한 채 기한이 지나면
          연락처는 공개되지 않고 정책에 따라 환불 절차가 시작됩니다.
        </p>
      </section>

      <section className="principles-section">
        <p className="principles-word" aria-hidden="true">HUMAN</p>
        <div>
          <p className="eyebrow">Our measure of trust</p>
          <h2>후기 대신,<br />과정을 먼저 보여드립니다.</h2>
          <p>확인되지 않은 성공담이나 가상의 이용자 수를 말하지 않습니다. 누가 무엇을 보고, 언제 동의하며, 어떤 조건에서 연결되는지 분명하게 설명합니다.</p>
        </div>
      </section>

      <section className="landing-section faq-section" id="faq">
        <EditorialIntro label="Questions, answered plainly" title={<>등록하기 전에<br />알아둘 것들.</>} />
        <div className="faq-list">
          {faqs.map(([question, answer], index) => (
            <details key={question}>
              <summary><span>{String(index + 1).padStart(2, "0")}</span>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="final-cta">
        <p className="eyebrow">When you are ready</p>
        <h2>나를 충분히 알려주세요.<br /><span>소개할 이유는 저희가 찾겠습니다.</span></h2>
        <p>프로필은 공개되지 않습니다. 저장하고 천천히 이어서 작성할 수 있습니다.</p>
        <TrackedCta className="button button-primary" placement="footer">
          {product.branding.primaryCta}
        </TrackedCta>
      </section>
    </>
  );
}
