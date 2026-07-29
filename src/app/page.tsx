import { TrackedCta } from "@/components/analytics/tracked-cta";
import { getProductConfig } from "@/config/product";

const steps = [
  {
    number: "01",
    title: "나를 충분히 알려주세요",
    body: "기본 정보뿐 아니라 일상, 성향, 연애관과 선호를 여러 단계로 차분히 작성합니다.",
  },
  {
    number: "02",
    title: "프로필을 검토합니다",
    body: "사진과 답변을 운영자가 직접 확인합니다. 일반 회원이 프로필 목록을 둘러보는 화면은 없습니다.",
  },
  {
    number: "03",
    title: "소개할 이유가 있을 때 연락드려요",
    body: "단순히 조건이 겹친다는 이유가 아니라 서로의 생활과 관계 기대가 어울리는지 함께 살핍니다.",
  },
];

const faqs = [
  [
    "가입하면 바로 누군가를 볼 수 있나요?",
    "아니요. 사람을 검색하거나 넘겨보는 서비스가 아닙니다. 프로필을 등록하고 검수를 마친 뒤, 소개할 이유가 충분한 사람이 있을 때 안내합니다.",
  ],
  [
    "제 프로필은 누가 볼 수 있나요?",
    "작성 중인 정보와 사진은 회원 본인과 승인된 운영자만 확인합니다. 다른 일반 회원은 프로필이나 사진을 검색할 수 없습니다.",
  ],
  [
    "프로필은 수정할 수 있나요?",
    "작성 중에는 언제든 저장하고 이어 쓸 수 있습니다. 제출 후 변경이 필요하면 새 버전으로 작성해 다시 검수를 받습니다.",
  ],
  [
    "어떤 정보를 받지 않나요?",
    "이전 연애 횟수나 성생활처럼 과도하게 민감한 정보는 묻지 않습니다. 연락처는 두 분이 모두 소개와 공개에 동의하고 각자의 결제가 서버에서 확인된 뒤에만 서로에게 공개합니다.",
  ],
] as const;

export default function HomePage() {
  const product = getProductConfig();
  return (
    <>
      <section className="landing-hero">
        <div className="hero-badge">찾는 일보다, 소개할 이유에 집중합니다</div>
        <h1>
          {product.branding.mainHeadline}
        </h1>
        <p>{product.branding.supportingHeadline}</p>
        <div className="hero-actions">
          <TrackedCta
            className="button button-primary"
            placement="hero"
          >
            {product.branding.primaryCta}
          </TrackedCta>
          <a className="button button-secondary" href="#how-it-works">
            어떻게 다른지 보기
          </a>
        </div>
        <p className="hero-note">
          회원가입과 프로필 등록은 무료입니다. 두 분 모두 소개를 원하고
          연락처 공개에 동의한 뒤에만 각자 {product.branding.feeDisplayText}을
          결제합니다.
        </p>
      </section>

      <section className="landing-section problem-section">
        <p className="eyebrow">왜 시작했나요</p>
        <h2>더 많은 프로필이 좋은 소개를 뜻하지는 않으니까요.</h2>
        <div className="problem-grid">
          <p>
            수많은 사진을 넘기며 빠르게 판단하는 일에 지치고, 친구에게 계속
            소개를 부탁하기도 조심스러운 순간이 있습니다.
          </p>
          <p>
            우리는 누군가의 맥락을 읽고, 서로가 원하는 관계를 함께 살핀 뒤,
            실제로 소개할 이유가 있는 한 사람을 제안하는 경험을 만듭니다.
          </p>
        </div>
      </section>

      <section className="landing-section" id="how-it-works">
        <p className="eyebrow">이용 방법</p>
        <h2>찾아다니지 않아도 되는 세 단계</h2>
        <div className="steps-grid">
          {steps.map((step) => (
            <article key={step.number}>
              <span>{step.number}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="comparison-section">
        <div className="comparison-heading">
          <p className="eyebrow">경험의 차이</p>
          <h2>많이 보여주는 대신, 제대로 읽습니다.</h2>
        </div>
        <div className="comparison-grid">
          <article>
            <span>일반적인 탐색형 서비스</span>
            <ul>
              <li>프로필 목록을 직접 탐색</li>
              <li>사진 중심의 빠른 판단</li>
              <li>여러 대화를 동시에 관리</li>
            </ul>
          </article>
          <article className="comparison-highlight">
            <span>이 서비스</span>
            <ul>
              <li>프로필을 등록하고 기다림</li>
              <li>일상·성향·연애관까지 검토</li>
              <li>이유가 있는 소개만 제안</li>
            </ul>
          </article>
        </div>
      </section>

      <section className="landing-section trust-section">
        <div>
          <p className="eyebrow">신뢰와 안전</p>
          <h2>보여주기 전에, 보호하는 방법부터 설계했습니다.</h2>
        </div>
        <div className="trust-grid">
          <article>
            <strong>휴대전화 인증</strong>
            <p>인증된 계정만 프로필을 작성하고 제출할 수 있습니다.</p>
          </article>
          <article>
            <strong>비공개 사진</strong>
            <p>공개 URL 없이 보관하고, 본인과 승인된 운영자만 확인합니다.</p>
          </article>
          <article>
            <strong>사람의 검수</strong>
            <p>제출된 사진과 답변을 운영자가 읽고 승인 여부를 결정합니다.</p>
          </article>
          <article>
            <strong>기록되는 운영</strong>
            <p>승인, 변경 요청, 제한 같은 운영 작업은 감사 기록에 남습니다.</p>
          </article>
        </div>
      </section>

      <section className="landing-section faq-section">
        <p className="eyebrow">자주 묻는 질문</p>
        <h2>등록하기 전에 궁금한 점</h2>
        <div className="faq-list">
          {faqs.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="final-cta">
        <p className="eyebrow">첫 단계</p>
        <h2>나를 충분히 알려주세요.</h2>
        <p>
          잘 어울릴 것 같은 사람이 나타나면, 왜 두 분을 소개하는지 먼저
          설명하겠습니다.
        </p>
        <TrackedCta className="button button-primary" placement="footer">
          {product.branding.primaryCta}
        </TrackedCta>
      </section>
    </>
  );
}
