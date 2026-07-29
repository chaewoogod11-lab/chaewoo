export const DEMO_SHARED_PASSWORD = "Example-only password 2026!";

export const DEMO_ACCOUNTS = [
  {
    key: "member-a",
    label: "회원 A · 소개/결제",
    email: "member-a@example.invalid",
    role: "member",
  },
  {
    key: "member-b",
    label: "회원 B · 소개/결제",
    email: "member-b@example.invalid",
    role: "member",
  },
  {
    key: "member-i",
    label: "회원 I · 피드백/안전",
    email: "member-i@example.invalid",
    role: "member",
  },
  {
    key: "new-member",
    label: "신규 회원 · 프로필 없음",
    email: "demo-new@example.invalid",
    role: "member",
  },
  {
    key: "partial-member",
    label: "작성 중 회원 · 부분 프로필",
    email: "demo-partial@example.invalid",
    role: "member",
  },
  {
    key: "submitted-member",
    label: "제출 회원 · 검토 대기",
    email: "demo-submitted@example.invalid",
    role: "member",
  },
  {
    key: "changes-member",
    label: "회원 · 수정 요청",
    email: "demo-changes@example.invalid",
    role: "member",
  },
  {
    key: "review-member",
    label: "회원 · 검토 중",
    email: "demo-review@example.invalid",
    role: "member",
  },
  {
    key: "suspended-member",
    label: "회원 · 계정 정지",
    email: "demo-suspended@example.invalid",
    role: "member",
  },
  {
    key: "operator",
    label: "운영자",
    email: "operator@example.invalid",
    role: "operator",
  },
  {
    key: "admin",
    label: "관리자",
    email: "admin@example.invalid",
    role: "admin",
  },
] as const;

function fixedId(namespace: string, index: number): string {
  const tail = String(index).padStart(12, namespace);
  return `${namespace.repeat(8)}-${namespace.repeat(4)}-4${namespace.repeat(3)}-8${namespace.repeat(3)}-${tail}`;
}

export const DEMO_SCENARIOS = [
  {
    group: "회원 가입",
    label: "프로필 없음",
    account: "demo-new@example.invalid",
    route: "/dashboard",
  },
  {
    group: "회원 가입",
    label: "부분 작성 프로필",
    account: "demo-partial@example.invalid",
    route: "/onboarding",
  },
  {
    group: "프로필 검수",
    label: "제출 완료",
    account: "demo-submitted@example.invalid",
    route: "/dashboard",
  },
  {
    group: "프로필 검수",
    label: "수정 요청",
    account: "demo-changes@example.invalid",
    route: "/dashboard",
  },
  {
    group: "프로필 검수",
    label: "운영자 검토 중",
    account: "demo-review@example.invalid",
    route: "/dashboard",
  },
  {
    group: "소개",
    label: "보낸 소개 · 양쪽 대기",
    account: "member-e@example.invalid",
    route: `/introductions/${fixedId("7", 2)}`,
  },
  {
    group: "소개",
    label: "한쪽 수락",
    account: "member-h@example.invalid",
    route: `/introductions/${fixedId("7", 3)}`,
  },
  {
    group: "결제",
    label: "연락처 동의 대기",
    account: "member-i@example.invalid",
    route: `/introductions/${fixedId("7", 6)}/connection`,
  },
  {
    group: "결제",
    label: "한쪽 결제 완료",
    account: "member-i@example.invalid",
    route: `/introductions/${fixedId("7", 8)}/connection`,
  },
  {
    group: "결제",
    label: "연락처 확인 가능",
    account: "member-i@example.invalid",
    route: `/introductions/${fixedId("7", 9)}/contact`,
  },
  {
    group: "안전",
    label: "피드백·신고·차단",
    account: "member-i@example.invalid",
    route: "/feedback",
  },
  {
    group: "운영",
    label: "검수·소개·안전",
    account: "operator@example.invalid",
    route: "/admin",
  },
  {
    group: "관리",
    label: "환불·제재·데이터",
    account: "admin@example.invalid",
    route: "/admin/operations",
  },
] as const;
