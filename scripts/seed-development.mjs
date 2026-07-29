import { createHash, createHmac } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { hashPassword } from "better-auth/crypto";
import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;
if (
  process.env.NODE_ENV !== "development" ||
  process.env.ENABLE_DEV_SEED !== "true"
) {
  throw new Error(
    "Development seed refused: set NODE_ENV=development and ENABLE_DEV_SEED=true.",
  );
}
if (!databaseUrl) throw new Error("DATABASE_URL is required.");
const serverSecret = process.env.BETTER_AUTH_SECRET;
if (!serverSecret || serverSecret.length < 32) {
  throw new Error("BETTER_AUTH_SECRET with at least 32 characters is required.");
}
const database = new URL(databaseUrl);
if (!["localhost", "127.0.0.1", "::1"].includes(database.hostname)) {
  throw new Error("Development seed refused: only a local PostgreSQL host is allowed.");
}

function fixedId(namespace, index) {
  const tail = String(index).padStart(12, namespace);
  return `${namespace.repeat(8)}-${namespace.repeat(4)}-4${namespace.repeat(3)}-8${namespace.repeat(3)}-${tail}`;
}

const password = "Example-only password 2026!";
const passwordHash = await hashPassword(password);
const acceptedAt = new Date("2026-07-28T00:00:00.000Z");
const operator = {
  id: fixedId("1", 101),
  accountId: fixedId("2", 101),
  name: "가상 운영자",
  email: "operator@example.invalid",
  role: "operator",
};
const admin = {
  id: fixedId("1", 102),
  accountId: fixedId("2", 102),
  name: "가상 관리자",
  email: "admin@example.invalid",
  role: "admin",
};
const demoStateMembers = [
  {
    id: fixedId("a", 101),
    accountId: fixedId("b", 101),
    name: "가상 신규 회원",
    email: "demo-new@example.invalid",
    role: "member",
    birthDate: "1997-03-12",
    gender: "woman",
    desiredGender: "man",
    accountStatus: "active",
    profileState: "none",
  },
  {
    id: fixedId("a", 102),
    accountId: fixedId("b", 102),
    profileId: fixedId("c", 102),
    revisionId: fixedId("d", 102),
    name: "가상 작성 중 회원",
    email: "demo-partial@example.invalid",
    role: "member",
    birthDate: "1994-08-21",
    gender: "man",
    desiredGender: "woman",
    accountStatus: "active",
    profileState: "draft",
  },
  {
    id: fixedId("a", 103),
    accountId: fixedId("b", 103),
    profileId: fixedId("c", 103),
    revisionId: fixedId("d", 103),
    name: "가상 제출 회원",
    email: "demo-submitted@example.invalid",
    role: "member",
    birthDate: "1993-05-18",
    gender: "woman",
    desiredGender: "man",
    accountStatus: "active",
    profileState: "submitted",
  },
  {
    id: fixedId("a", 104),
    accountId: fixedId("b", 104),
    profileId: fixedId("c", 104),
    revisionId: fixedId("d", 104),
    name: "가상 수정 요청 회원",
    email: "demo-changes@example.invalid",
    role: "member",
    birthDate: "1992-11-04",
    gender: "man",
    desiredGender: "woman",
    accountStatus: "active",
    profileState: "changes_requested",
  },
  {
    id: fixedId("a", 105),
    accountId: fixedId("b", 105),
    profileId: fixedId("c", 105),
    revisionId: fixedId("d", 105),
    name: "가상 검토 중 회원",
    email: "demo-review@example.invalid",
    role: "member",
    birthDate: "1996-01-28",
    gender: "woman",
    desiredGender: "man",
    accountStatus: "active",
    profileState: "under_review",
  },
  {
    id: fixedId("a", 106),
    accountId: fixedId("b", 106),
    profileId: fixedId("c", 106),
    revisionId: fixedId("d", 106),
    name: "가상 정지 회원",
    email: "demo-suspended@example.invalid",
    role: "member",
    birthDate: "1990-09-09",
    gender: "man",
    desiredGender: "woman",
    accountStatus: "suspended",
    profileState: "approved",
  },
];
const memberNames = [
  "가상 회원 A",
  "가상 회원 B",
  "가상 조건충돌 C",
  "가상 일시정지 D",
  "가상 회원 E",
  "가상 회원 F",
  "가상 회원 G",
  "가상 회원 H",
  "가상 회원 I",
  "가상 회원 J",
];
const members = memberNames.map((name, index) => ({
  id: fixedId("1", index + 1),
  accountId: fixedId("2", index + 1),
  profileId: fixedId("3", index + 1),
  revisionId: fixedId("4", index + 1),
  name,
  email: `member-${String.fromCharCode(97 + index)}@example.invalid`,
  role: "member",
  gender: index % 2 === 0 ? "woman" : "man",
  desiredGender: index % 2 === 0 ? "man" : "woman",
  birthDate: `${1991 + (index % 7)}-0${(index % 8) + 1}-15`,
  profileStatus: index === 3 ? "paused" : "approved",
}));
const accounts = [...members, ...demoStateMembers, operator, admin];

function sectionsFor(member, index) {
  const region = index % 3 === 0 ? "서울 마포구" : index % 3 === 1 ? "서울 성동구" : "경기 수원시";
  const smoking = index === 2 ? "regularly" : "never";
  return {
    basic: {
      nickname: `가상${String.fromCharCode(65 + index)}`,
      heightCm: member.gender === "woman" ? 165 + (index % 5) : 175 + (index % 5),
      region,
      occupationOrSchool: index % 2 === 0 ? "예시 디자인 스튜디오" : "예시 기술 연구소",
      field: index % 2 === 0 ? "서비스 기획" : "소프트웨어 개발",
      smoking,
      drinking: index % 3 === 0 ? "monthly" : "weekly_1",
      religion: index === 6 ? "천주교" : "무교",
      military: member.gender === "man" ? "completed" : "not_applicable",
      languages: ["한국어"],
      relationshipGoal: index >= 8 ? "marriage_minded" : index % 4 === 0 ? "slow_serious" : "serious",
    },
    lifestyle: {
      weekdayRoutine: `평일에는 맡은 일을 집중해서 마치고 저녁에는 ${index % 2 === 0 ? "러닝과 독서" : "요리와 산책"}를 하며 지냅니다.`,
      weekendStyle: `주말에는 ${index % 3 === 0 ? "전시와 동네 산책" : "가까운 사람과 식사하고 한적한 카페 방문"}을 즐기고 하루는 충분히 쉽니다.`,
      socialGroupSize: index % 3 === 0 ? "small" : "mixed",
      drinkingEnjoyment: (index % 3) + 2,
      exerciseFrequency: index % 2 === 0 ? "주 3회 러닝" : "주 2회 수영",
      planningStyle: (index % 3) + 3,
      aloneTimeNeed: (index % 2) + 3,
      sleepSchedule: index % 2 === 0 ? "early" : "flexible",
      currentJoy: "좋아하는 일을 꾸준히 배우고 가까운 사람들과 편안한 시간을 보내는 일이 즐겁습니다.",
      idealDayOff: "느긋한 아침을 먹고 산책한 뒤 새로운 공간을 함께 발견하는 하루를 좋아합니다.",
    },
    personality: {
      initiatesConversation: (index % 3) + 3,
      verbalEmotion: (index % 2) + 3,
      directConflictTalk: (index % 3) + 3,
      logicInDecisions: (index % 2) + 3,
      noticesMood: 4,
      valuesPlanning: (index % 3) + 3,
      enjoysNovelty: (index % 2) + 3,
      frequentContact: (index % 3) + 3,
      activeAffection: (index % 2) + 3,
      needsAloneTime: (index % 2) + 3,
      caresAboutEvaluation: 2,
      needsConflictPause: 3,
      friendDescription: "친구들은 차분하게 이야기를 듣고 필요한 순간에는 솔직하게 말하는 사람이라고 설명합니다.",
      greatestStrength: "약속을 지키고 상대의 생활 리듬을 존중하면서 꾸준히 표현하는 점이 장점입니다.",
      recurringWeakness: "생각을 정리하느라 답이 늦을 때가 있어 상황을 먼저 설명하려고 노력합니다.",
      becomingClose: "처음에는 차분하지만 가까워지면 장난과 일상 이야기를 자주 나누는 편입니다.",
      currentInterest:
        index % 2 === 0
          ? "요즘은 러닝과 독서를 꾸준히 이어가며 작은 전시 공간을 찾아다니는 데 관심이 많습니다."
          : "요즘은 새로운 요리를 배우고 수영을 꾸준히 하면서 낯선 동네를 천천히 탐방하는 일을 즐깁니다.",
    },
    relationship: {
      mostImportant: "서로의 생활을 존중하면서 필요한 감정을 솔직하게 말할 수 있는 신뢰를 중요하게 생각합니다.",
      contactFrequency: index % 2 === 0 ? "하루에 몇 번 자연스럽게" : "아침과 저녁에 꾸준히",
      meetingsPerWeek: 2,
      affectionNeed: "말과 행동으로 꾸준히 표현",
      conflictResolution: "감정을 정리한 뒤 같은 날 차분하게 이야기하고 서로 이해한 내용을 확인하고 싶습니다.",
      personalLifeBoundary: "각자의 친구와 취미를 존중하되 중요한 일상은 자연스럽게 공유하고 싶습니다.",
      closenessPace: index % 2 === 0 ? "balanced" : "slow",
      publicRelationship: "flexible",
      longDistance: index % 3 === 2 ? "no" : "maybe",
      marriageView: "좋은 관계가 충분히 쌓이면 결혼도 자연스럽게 함께 고민할 수 있다고 생각합니다.",
      oppositeGenderFriends: "기존 친구 관계를 존중하되 오해가 생기지 않도록 서로 투명하게 이야기하고 싶습니다.",
      neverRepeat: "불편한 감정을 오래 미루다가 한 번에 꺼내는 방식은 반복하지 않으려고 합니다.",
      learnedFromRelationship: "기대와 경계를 직접 말하고 상대의 답을 확인하는 것이 중요하다고 배웠습니다.",
    },
    preferences: {
      minAge: 25,
      maxAge: 40,
      regions: ["서울", "경기"],
      minHeightCm: 150,
      maxHeightCm: 195,
      workStyle: "any",
      smokingAllowed: "never_only",
      drinkingAllowed: "weekly_ok",
      religionPreference: "서로의 선택을 존중하는 사람",
      longDistanceAllowed: index % 3 === 2 ? "no" : "maybe",
      ageImportance: "must",
      regionImportance: "must",
      heightImportance: "not_important",
      workImportance: "not_important",
      smokingImportance: "must",
      drinkingImportance: "prefer",
      religionImportance: "not_important",
      traits: ["차분함", "솔직함", "감정적으로 성숙한"],
      comfortablePerson: "서로의 리듬을 존중하면서 필요한 표현은 분명하게 하는 사람과 편안합니다.",
      previousAttraction: "자기 생활을 꾸준히 돌보고 가까운 사람에게 다정한 유형에게 끌렸습니다.",
      appearanceIdeal: "단정하고 자신의 분위기가 자연스럽게 드러나는 사람을 좋아합니다.",
      personalityIdeal: "차분하게 대화하고 다른 사람을 함부로 평가하지 않는 사람이 좋습니다.",
      avoidTraits: "연락을 통제하거나 갈등에서 일방적으로 관계를 끊는 방식은 피하고 싶습니다.",
      mustMeet: "서로의 일과 취미를 응원하면서 새로운 경험도 함께 즐길 수 있는 사람을 만나고 싶습니다.",
    },
    introduction: {
      introduction: `자신의 일과 생활을 꾸준히 돌보면서도 가까운 사람과는 따뜻하게 일상을 나누는 ${member.name}입니다. 새로운 동네를 걷고 작은 공간을 발견하는 일을 좋아해요. 서로의 생활을 존중하며 편하게 의지할 수 있는 진지한 관계를 만나고 싶습니다.`,
      mainFocus: "요즘은 맡은 일과 규칙적인 생활을 이어가는 데 가장 많은 시간을 쓰고 있습니다.",
      memorableExperience: "짧은 여행에서 우연히 작은 전시를 발견하고 오래 머물렀던 경험이 기억에 남습니다.",
      wantToDoTogether: "좋아하는 동네를 번갈아 소개하고 계절마다 새로운 산책 코스를 함께 찾고 싶습니다.",
      firstMeetingTopic: "요즘 몰입했던 일이나 자주 찾게 되는 장소에 관해 편하게 이야기하고 싶습니다.",
      goodRelationship: "각자 자신의 삶을 돌보면서도 기쁜 일과 어려운 일을 자연스럽게 나누는 관계입니다.",
    },
  };
}

const profileSections = members.map((member, index) => sectionsFor(member, index));
const photoBytes = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
const photoChecksum = createHash("sha256").update(photoBytes).digest("hex");
const evidenceBytes = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);
const evidenceChecksum = createHash("sha256")
  .update(evidenceBytes)
  .digest("hex");
const photos = members.flatMap((member, memberIndex) =>
  [1, 2, 3].map((position) => {
    const sequence = memberIndex * 3 + position;
    return {
      id: fixedId("5", sequence),
      profileId: member.profileId,
      revisionId: member.revisionId,
      storageKey: fixedId("6", sequence),
      position,
    };
  }),
);

function limitedSnapshot(subject, sections) {
  const region = sections.basic.region.split(/\s+/)[0];
  const age = 2026 - Number(subject.birthDate.slice(0, 4));
  return {
    displayName: sections.basic.nickname,
    age,
    activityRegion: region,
    occupationDisplay: `${sections.basic.occupationOrSchool} · ${sections.basic.field}`,
    introduction: sections.introduction.introduction,
    lifestyleHighlights: [
      sections.lifestyle.weekendStyle,
      sections.lifestyle.exerciseFrequency,
      sections.lifestyle.currentJoy,
    ],
    relationshipHighlights: [
      sections.relationship.mostImportant,
      sections.relationship.contactFrequency,
      sections.relationship.conflictResolution,
      sections.introduction.goodRelationship,
    ],
    interestHighlights: [
      sections.personality.currentInterest,
      sections.introduction.wantToDoTogether,
    ],
  };
}

const reason =
  "두 분 모두 자신의 생활 리듬을 꾸준히 지키면서 가까운 사람과는 일상을 따뜻하게 나누고 싶다고 적어주셨어요. 갈등이 생겼을 때 감정을 오래 미루기보다 차분하게 대화하고 서로 이해한 내용을 확인하고 싶다는 점도 닮았습니다. 각자의 취미와 혼자만의 시간을 존중하면서 새로운 동네와 공간을 함께 발견하고 싶다는 바람이 구체적으로 이어져, 편안하게 이야기를 시작해볼 이유가 충분하다고 생각했습니다.";
const now = new Date("2026-07-28T12:00:00.000Z");
const proposals = [
  { id: fixedId("7", 1), a: 0, b: 1, status: "draft", responses: ["pending", "pending"], active: false, sentAt: null, expiresAt: new Date(now.getTime() + 72 * 3600000) },
  { id: fixedId("7", 2), a: 4, b: 5, status: "sent", responses: ["pending", "pending"], active: true, sentAt: now, expiresAt: new Date(now.getTime() + 48 * 3600000) },
  { id: fixedId("7", 3), a: 6, b: 7, status: "sent", responses: ["accepted", "pending"], active: true, sentAt: now, expiresAt: new Date(now.getTime() + 24 * 3600000) },
  { id: fixedId("7", 4), a: 0, b: 2, status: "declined", responses: ["pending", "declined"], active: false, sentAt: new Date(now.getTime() - 96 * 3600000), expiresAt: new Date(now.getTime() - 24 * 3600000) },
  { id: fixedId("7", 5), a: 1, b: 2, status: "expired", responses: ["pending", "pending"], active: false, sentAt: new Date(now.getTime() - 96 * 3600000), expiresAt: new Date(now.getTime() - 24 * 3600000) },
  { id: fixedId("7", 6), a: 8, b: 9, status: "mutually_accepted", responses: ["accepted", "accepted"], active: true, sentAt: new Date(now.getTime() - 24 * 3600000), expiresAt: new Date(now.getTime() + 48 * 3600000) },
  { id: fixedId("7", 7), a: 8, b: 9, status: "mutually_accepted", responses: ["accepted", "accepted"], active: false, sentAt: new Date(now.getTime() - 24 * 3600000), expiresAt: new Date(now.getTime() + 48 * 3600000) },
  { id: fixedId("7", 8), a: 8, b: 9, status: "mutually_accepted", responses: ["accepted", "accepted"], active: false, sentAt: new Date(now.getTime() - 24 * 3600000), expiresAt: new Date(now.getTime() + 48 * 3600000) },
  { id: fixedId("7", 9), a: 8, b: 9, status: "mutually_accepted", responses: ["accepted", "accepted"], active: false, sentAt: new Date(now.getTime() - 24 * 3600000), expiresAt: new Date(now.getTime() + 48 * 3600000) },
  { id: fixedId("7", 10), a: 8, b: 9, status: "mutually_accepted", responses: ["accepted", "accepted"], active: false, sentAt: new Date(now.getTime() - 24 * 3600000), expiresAt: new Date(now.getTime() + 48 * 3600000) },
  { id: fixedId("7", 11), a: 8, b: 9, status: "mutually_accepted", responses: ["accepted", "accepted"], active: false, sentAt: new Date(now.getTime() - 96 * 3600000), expiresAt: new Date(now.getTime() - 24 * 3600000) },
  { id: fixedId("7", 12), a: 8, b: 9, status: "mutually_accepted", responses: ["accepted", "accepted"], active: false, sentAt: new Date(now.getTime() - 96 * 3600000), expiresAt: new Date(now.getTime() - 24 * 3600000) },
  { id: fixedId("7", 13), a: 8, b: 9, status: "mutually_accepted", responses: ["accepted", "accepted"], active: false, sentAt: new Date(now.getTime() - 96 * 3600000), expiresAt: new Date(now.getTime() - 24 * 3600000) },
  { id: fixedId("7", 14), a: 8, b: 9, status: "mutually_accepted", responses: ["accepted", "accepted"], active: false, sentAt: new Date(now.getTime() - 96 * 3600000), expiresAt: new Date(now.getTime() - 24 * 3600000) },
];

const connectionSeeds = [
  { proposalIndex: 5, status: "awaiting_contact_consent", consented: false, obligations: null },
  { proposalIndex: 6, status: "awaiting_payments", consented: true, obligations: ["pending", "pending"] },
  { proposalIndex: 7, status: "partially_paid", consented: true, obligations: ["paid", "pending"] },
  { proposalIndex: 8, status: "fully_paid", consented: true, obligations: ["paid", "paid"] },
  { proposalIndex: 9, status: "contact_revealed", consented: true, obligations: ["paid", "paid"], contactAccessed: true },
  { proposalIndex: 10, status: "payment_expired", consented: true, obligations: ["cancelled", "cancelled"], expired: true },
  { proposalIndex: 11, status: "refund_pending", consented: true, obligations: ["refund_pending", "cancelled"], expired: true, refund: "requested" },
  { proposalIndex: 12, status: "refunded", consented: true, obligations: ["refunded", "cancelled"], expired: true, refund: "completed" },
  { proposalIndex: 13, status: "refund_pending", consented: true, obligations: ["refund_pending", "cancelled"], expired: true, refund: "failed" },
];

const sql = postgres(databaseUrl, { max: 1 });
try {
  await sql.begin(async (tx) => {
    for (const [index, account] of accounts.entries()) {
      const member = "profileId" in account ? account : null;
      await tx`
        insert into "user" (
          id, name, email, email_verified, phone_number, phone_number_verified,
          birth_date, gender, desired_gender, activity_region, affiliation,
          occupation, adult_confirmed, adult_confirmed_at, terms_accepted,
          terms_accepted_at, terms_version, privacy_accepted,
          privacy_accepted_at, privacy_version, marketing_consent, role,
          account_status, created_at, updated_at
        ) values (
          ${account.id}, ${account.name}, ${account.email}, true,
          ${`+820000${String(index + 1).padStart(6, "0")}`}, true,
          ${member?.birthDate ?? "1990-01-01"},
          ${member?.gender ?? "woman"}, ${member?.desiredGender ?? "all"},
          '서울', '예시 조직', '예시 직무', true, ${acceptedAt}, true,
          ${acceptedAt}, '2026-07-27', true, ${acceptedAt}, '2026-07-27',
          false, ${account.role}, ${account.accountStatus ?? "active"}, ${acceptedAt}, ${acceptedAt}
        )
        on conflict (id) do update set
          name = excluded.name, email = excluded.email,
          phone_number = excluded.phone_number, phone_number_verified = true,
          role = excluded.role, account_status = excluded.account_status,
          birth_date = excluded.birth_date, gender = excluded.gender,
          desired_gender = excluded.desired_gender, updated_at = excluded.updated_at
      `;
      await tx`
        insert into account (
          id, account_id, provider_id, user_id, password, created_at, updated_at
        ) values (
          ${account.accountId}, ${account.id}, 'credential', ${account.id},
          ${passwordHash}, ${acceptedAt}, ${acceptedAt}
        )
        on conflict (id) do update set password = excluded.password, updated_at = excluded.updated_at
      `;
    }

    for (const [index, member] of members.entries()) {
      await tx`
        insert into member_profile (
          id, user_id, status, active_revision_number, completion_percent,
          submitted_at, reviewed_at, approved_at, created_at, updated_at
        ) values (
          ${member.profileId}, ${member.id}, ${member.profileStatus}, 1, 100,
          ${acceptedAt}, ${acceptedAt}, ${acceptedAt}, ${acceptedAt}, ${acceptedAt}
        )
        on conflict (id) do update set
          status = excluded.status, active_revision_number = 1,
          completion_percent = 100, submitted_at = excluded.submitted_at,
          reviewed_at = excluded.reviewed_at, approved_at = excluded.approved_at,
          updated_at = excluded.updated_at
      `;
      await tx`
        insert into profile_revision (
          id, profile_id, revision_number, state, submitted_at, created_at, updated_at
        ) values (
          ${member.revisionId}, ${member.profileId}, 1, 'submitted',
          ${acceptedAt}, ${acceptedAt}, ${acceptedAt}
        )
        on conflict (id) do update set state = 'submitted', submitted_at = excluded.submitted_at, updated_at = excluded.updated_at
      `;
      for (const [section, payload] of Object.entries(profileSections[index])) {
        const visibility = section === "basic" || section === "introduction"
          ? "candidate_preview"
          : "operator_private";
        await tx`
          insert into profile_section (
            revision_id, section, visibility, payload, is_complete, created_at, updated_at
          ) values (
            ${member.revisionId}, ${section}, ${visibility}, ${tx.json(payload)},
            1, ${acceptedAt}, ${acceptedAt}
          )
          on conflict (revision_id, section) do update set
            visibility = excluded.visibility, payload = excluded.payload,
            is_complete = 1, updated_at = excluded.updated_at
        `;
      }
      await tx`
        insert into profile_review (
          id, profile_id, revision_id, reviewer_id, decision,
          member_message, internal_reason, created_at
        ) values (
          ${fixedId("8", index + 1)}, ${member.profileId}, ${member.revisionId},
          ${operator.id}, 'approved', '', '개발용 가상 프로필 승인', ${acceptedAt}
        ) on conflict (id) do nothing
      `;
    }

    const templateSections = sectionsFor(members[0], 0);
    for (const [index, member] of demoStateMembers.entries()) {
      if (member.profileState === "none") continue;
      const submitted = member.profileState !== "draft";
      const reviewed = ["changes_requested", "under_review", "approved"].includes(
        member.profileState,
      );
      const approved = member.profileState === "approved";
      await tx`
        insert into member_profile (
          id, user_id, status, active_revision_number, completion_percent,
          submitted_at, reviewed_at, approved_at, created_at, updated_at
        ) values (
          ${member.profileId}, ${member.id}, ${member.profileState}, 1,
          ${member.profileState === "draft" ? 15 : 100},
          ${submitted ? acceptedAt : null}, ${reviewed ? acceptedAt : null},
          ${approved ? acceptedAt : null}, ${acceptedAt}, ${acceptedAt}
        )
        on conflict (id) do update set
          status = excluded.status,
          completion_percent = excluded.completion_percent,
          submitted_at = excluded.submitted_at,
          reviewed_at = excluded.reviewed_at,
          approved_at = excluded.approved_at,
          updated_at = excluded.updated_at
      `;
      await tx`
        insert into profile_revision (
          id, profile_id, revision_number, state, submitted_at, created_at, updated_at
        ) values (
          ${member.revisionId}, ${member.profileId}, 1,
          ${submitted ? "submitted" : "draft"},
          ${submitted ? acceptedAt : null}, ${acceptedAt}, ${acceptedAt}
        )
        on conflict (id) do update set
          state = excluded.state, submitted_at = excluded.submitted_at,
          updated_at = excluded.updated_at
      `;
      const sections =
        member.profileState === "draft"
          ? [["basic", templateSections.basic]]
          : Object.entries(templateSections);
      for (const [section, payload] of sections) {
        await tx`
          insert into profile_section (
            revision_id, section, visibility, payload, is_complete,
            created_at, updated_at
          ) values (
            ${member.revisionId}, ${section},
            ${section === "basic" || section === "introduction"
              ? "candidate_preview"
              : "operator_private"},
            ${tx.json(payload)}, 1, ${acceptedAt}, ${acceptedAt}
          )
          on conflict (revision_id, section) do update set
            payload = excluded.payload, is_complete = 1,
            updated_at = excluded.updated_at
        `;
      }
      if (reviewed) {
        await tx`
          insert into profile_review (
            id, profile_id, revision_id, reviewer_id, decision,
            member_message, internal_reason, created_at
          ) values (
            ${fixedId("e", 100 + index)}, ${member.profileId},
            ${member.revisionId}, ${operator.id},
            ${member.profileState === "approved"
              ? "approved"
              : member.profileState},
            ${member.profileState === "changes_requested"
              ? "소개문에서 본인의 생활 모습을 조금 더 구체적으로 적어주세요."
              : ""},
            '개발용 상태 확인을 위한 가상 검토 기록', ${acceptedAt}
          ) on conflict (id) do nothing
        `;
      }
    }

    for (const photo of photos) {
      await tx`
        insert into profile_photo (
          id, profile_id, storage_key, position, content_type, byte_size,
          checksum_sha256, created_at, updated_at
        ) values (
          ${photo.id}, ${photo.profileId}, ${photo.storageKey}, ${photo.position},
          'image/png', ${photoBytes.length}, ${photoChecksum}, ${acceptedAt}, ${acceptedAt}
        )
        on conflict (id) do update set
          storage_key = excluded.storage_key, position = excluded.position,
          content_type = excluded.content_type, byte_size = excluded.byte_size,
          checksum_sha256 = excluded.checksum_sha256, removed_at = null,
          updated_at = excluded.updated_at
      `;
      await tx`
        insert into profile_revision_photo (
          revision_id, photo_id, position, created_at
        ) values (
          ${photo.revisionId}, ${photo.id}, ${photo.position}, ${acceptedAt}
        ) on conflict (revision_id, photo_id) do update set position = excluded.position
      `;
    }

    for (const proposal of proposals) {
      const memberA = members[proposal.a];
      const memberB = members[proposal.b];
      const pairKey = [memberA.profileId, memberB.profileId].sort().join(":");
      const sentAt = proposal.sentAt;
      const closedAt = ["declined", "expired", "mutually_accepted"].includes(proposal.status) ? now : null;
      await tx`
        insert into introduction_proposal (
          id, pair_key, member_a_profile_id, member_b_profile_id,
          member_a_revision_id, member_b_revision_id, created_by_user_id,
          status, internal_rationale, member_a_reason, member_b_reason,
          compatibility, internal_notes, expires_at, ready_at, sent_at,
          closed_at, created_at, updated_at
        ) values (
          ${proposal.id}, ${pairKey}, ${memberA.profileId}, ${memberB.profileId},
          ${memberA.revisionId}, ${memberB.revisionId}, ${operator.id},
          ${proposal.status}, '개발 시드용 양방향 생활·관계 기대 비교 근거입니다.',
          ${reason}, ${reason}, ${tx.json({ seeded: true, aToB: 78, bToA: 74, mutualMinimum: 74 })},
          '실제 개인정보가 아닌 완전한 가상 데이터입니다.', ${proposal.expiresAt},
          ${sentAt}, ${sentAt}, ${closedAt}, ${acceptedAt}, ${acceptedAt}
        )
        on conflict (id) do update set
          status = excluded.status, expires_at = excluded.expires_at,
          sent_at = excluded.sent_at, closed_at = excluded.closed_at,
          updated_at = excluded.updated_at
      `;
      for (const [sideIndex, memberIndex] of [proposal.a, proposal.b].entries()) {
        const member = members[memberIndex];
        await tx`
          insert into introduction_participant (
            proposal_id, member_profile_id, side, response, responded_at,
            active, concurrency_override, created_at
          ) values (
            ${proposal.id}, ${member.profileId}, ${sideIndex === 0 ? "a" : "b"},
            ${proposal.responses[sideIndex]},
            ${proposal.responses[sideIndex] === "pending" ? null : now},
            ${proposal.active}, false, ${acceptedAt}
          )
          on conflict (proposal_id, member_profile_id) do update set
            response = excluded.response, responded_at = excluded.responded_at,
            active = excluded.active, concurrency_override = false
        `;
      }
      if (proposal.status === "draft") continue;
      for (const [recipientIndex, subjectIndex, memberFacingReason] of [
        [proposal.a, proposal.b, reason],
        [proposal.b, proposal.a, reason],
      ]) {
        const recipient = members[recipientIndex];
        const subject = members[subjectIndex];
        await tx`
          insert into introduction_snapshot (
            proposal_id, recipient_profile_id, subject_profile_id,
            member_facing_reason, payload, created_at
          ) values (
            ${proposal.id}, ${recipient.profileId}, ${subject.profileId},
            ${memberFacingReason}, ${tx.json(limitedSnapshot(subject, profileSections[subjectIndex]))},
            ${sentAt ?? acceptedAt}
          )
          on conflict (proposal_id, recipient_profile_id) do nothing
        `;
        const subjectPhotos = photos.filter((photo) => photo.profileId === subject.profileId);
        for (const photo of subjectPhotos) {
          await tx`
            insert into introduction_snapshot_photo (
              proposal_id, recipient_profile_id, photo_id, position, created_at
            ) values (
              ${proposal.id}, ${recipient.profileId}, ${photo.id}, ${photo.position},
              ${sentAt ?? acceptedAt}
            ) on conflict (proposal_id, recipient_profile_id, photo_id) do nothing
          `;
        }
      }
    }

    for (const [connectionIndex, seed] of connectionSeeds.entries()) {
      const proposal = proposals[seed.proposalIndex];
      const memberA = members[proposal.a];
      const memberB = members[proposal.b];
      const connectionId = fixedId("9", connectionIndex + 1);
      const deadline = seed.expired
        ? new Date(now.getTime() - 2 * 3600000)
        : new Date(now.getTime() + 48 * 3600000);
      const releasedAt = ["fully_paid", "contact_revealed"].includes(seed.status)
        ? now
        : null;
      await tx`
        insert into introduction_connection (
          id, proposal_id, status, payment_deadline, both_consented_at,
          fully_paid_at, contact_released_at, closed_at, created_at, updated_at
        ) values (
          ${connectionId}, ${proposal.id}, ${seed.status},
          ${seed.consented ? deadline : null}, ${seed.consented ? acceptedAt : null},
          ${releasedAt}, ${releasedAt},
          ${["payment_expired", "refunded"].includes(seed.status) ? now : null},
          ${acceptedAt}, ${acceptedAt}
        ) on conflict (proposal_id) do update set
          status = excluded.status, payment_deadline = excluded.payment_deadline,
          both_consented_at = excluded.both_consented_at,
          fully_paid_at = excluded.fully_paid_at,
          contact_released_at = excluded.contact_released_at,
          closed_at = excluded.closed_at, updated_at = excluded.updated_at
      `;
      for (const [sideIndex, member] of [memberA, memberB].entries()) {
        await tx`
          insert into connection_participant (
            connection_id, member_profile_id, user_id, side, created_at
          ) values (
            ${connectionId}, ${member.profileId}, ${member.id},
            ${sideIndex === 0 ? "a" : "b"}, ${acceptedAt}
          ) on conflict (connection_id, member_profile_id) do nothing
        `;
        if (seed.consented) {
          const phoneNumber = `+820000${String(member === memberA ? 11 : 12).padStart(6, "0")}`;
          const realPhoneNumber = accounts.findIndex((account) => account.id === member.id) + 1;
          const storedPhoneNumber = `+820000${String(realPhoneNumber).padStart(6, "0")}`;
          const fingerprint = createHmac("sha256", serverSecret)
            .update(storedPhoneNumber)
            .digest("hex");
          await tx`
            insert into contact_share_consent (
              id, connection_id, member_profile_id, contact_method, status,
              masked_value, value_fingerprint, consent_text_version,
              consented_at, created_at, updated_at
            ) values (
              ${fixedId("b", connectionIndex * 2 + sideIndex + 1)},
              ${connectionId}, ${member.profileId}, 'verified_mobile',
              'consented', ${`${phoneNumber.slice(0, 3)}-****-${storedPhoneNumber.slice(-4)}`},
              ${fingerprint}, '2026-07-phase4-draft', ${acceptedAt},
              ${acceptedAt}, ${acceptedAt}
            ) on conflict (connection_id, member_profile_id, contact_method) do update set
              status = 'consented', masked_value = excluded.masked_value,
              value_fingerprint = excluded.value_fingerprint,
              withdrawn_at = null, updated_at = excluded.updated_at
          `;
        }
        const obligationState = seed.obligations?.[sideIndex];
        if (!obligationState) continue;
        const obligationId = fixedId("a", connectionIndex * 2 + sideIndex + 1);
        const paid = ["paid", "refund_pending", "refunded"].includes(obligationState);
        const paymentKey = paid ? `fake_success_seed_order_${connectionIndex}_${sideIndex}` : null;
        await tx`
          insert into payment_obligation (
            id, connection_id, participant_profile_id, user_id, provider,
            state, currency, amount, proposal_id, product_description,
            payment_deadline, provider_payment_key, provider_status, paid_at,
            refunded_at, created_at, updated_at
          ) values (
            ${obligationId}, ${connectionId}, ${member.profileId}, ${member.id},
            'fake', ${obligationState}, 'KRW', 5000, ${proposal.id},
            '서비스명 소개 연결 이용권', ${deadline}, ${paymentKey},
            ${paid ? (obligationState === "refunded" ? "CANCELED" : "DONE") : null},
            ${paid ? acceptedAt : null},
            ${obligationState === "refunded" ? now : null},
            ${acceptedAt}, ${acceptedAt}
          ) on conflict (id) do update set
            state = excluded.state, provider_payment_key = excluded.provider_payment_key,
            provider_status = excluded.provider_status, paid_at = excluded.paid_at,
            refunded_at = excluded.refunded_at, updated_at = excluded.updated_at
        `;
        if (paid) {
          await tx`
            insert into payment_attempt (
              id, obligation_id, provider, order_id, state, expected_currency,
              expected_amount, provider_payment_key, provider_status,
              confirmation_idempotency_key, initiated_at, confirmed_at,
              created_at, updated_at
            ) values (
              ${fixedId("c", connectionIndex * 2 + sideIndex + 1)},
              ${obligationId}, 'fake', ${`seed_order_${connectionIndex}_${sideIndex}`},
              'succeeded', 'KRW', 5000, ${paymentKey}, 'DONE',
              ${`seed_confirm_${connectionIndex}_${sideIndex}`},
              ${acceptedAt}, ${acceptedAt}, ${acceptedAt}, ${acceptedAt}
            ) on conflict (id) do nothing
          `;
        }
      }
      if (seed.refund) {
        const obligationId = fixedId("a", connectionIndex * 2 + 1);
        const refundId = fixedId("d", connectionIndex + 1);
        await tx`
          insert into refund_request (
            id, obligation_id, provider, idempotency_key, kind, status,
            reason, amount, currency, requested_by_user_id, actor_kind,
            provider_transaction_key, requested_at, processing_at,
            completed_at, failed_at, failure_code, created_at, updated_at
          ) values (
            ${refundId}, ${obligationId}, 'fake',
            ${`seed_refund_${connectionIndex}`}, 'automatic_expiry',
            ${seed.refund}, '상대방 결제 기한 만료에 따른 개발용 전액 자동 환불입니다.',
            5000, 'KRW', null, 'system',
            ${seed.refund === "completed" ? `seed_cancel_${connectionIndex}` : null},
            ${acceptedAt}, ${seed.refund !== "requested" ? acceptedAt : null},
            ${seed.refund === "completed" ? now : null},
            ${seed.refund === "failed" ? now : null},
            ${seed.refund === "failed" ? "FAKE_REFUND_FAILED" : null},
            ${acceptedAt}, ${acceptedAt}
          ) on conflict (id) do update set
            status = excluded.status, completed_at = excluded.completed_at,
            failed_at = excluded.failed_at, failure_code = excluded.failure_code,
            updated_at = excluded.updated_at
        `;
      }
      if (seed.contactAccessed) {
        await tx`
          insert into contact_access_ledger (
            id, proposal_id, connection_id, viewer_user_id,
            other_participant_profile_id, access_type, access_kind,
            request_metadata, created_at
          ) values (
            ${fixedId("e", connectionIndex + 1)}, ${proposal.id}, ${connectionId},
            ${memberA.id}, ${memberB.profileId}, 'verified_mobile',
            'first_reveal', ${tx.json({ seeded: true })}, ${now}
          ) on conflict (id) do nothing
        `;
      }
    }

    const feedbackConnectionId = fixedId("9", 5);
    const feedbackProposalId = proposals[9].id;
    const feedbackMembers = [members[8], members[9]];
    const feedbackCheckpoints = [
      ["initial_conversation", new Date(now.getTime() - 48 * 3600000)],
      ["first_meeting", new Date(now.getTime() + 4 * 24 * 3600000)],
      ["relationship_outcome", new Date(now.getTime() + 18 * 24 * 3600000)],
    ];
    let feedbackRequestIndex = 0;
    for (const member of feedbackMembers) {
      for (const [checkpoint, dueAt] of feedbackCheckpoints) {
        feedbackRequestIndex += 1;
        const requestId = fixedId("f", feedbackRequestIndex);
        const completed =
          member === feedbackMembers[0] &&
          checkpoint === "initial_conversation";
        await tx`
          insert into feedback_request (
            id, connection_id, proposal_id, participant_profile_id, user_id,
            checkpoint, state, due_at, completed_at, reminder_count,
            created_at, updated_at
          ) values (
            ${requestId}, ${feedbackConnectionId}, ${feedbackProposalId},
            ${member.profileId}, ${member.id}, ${checkpoint},
            ${completed ? "completed" : "pending"}, ${dueAt},
            ${completed ? now : null}, 0, ${acceptedAt}, ${acceptedAt}
          ) on conflict (id) do update set
            state = excluded.state, due_at = excluded.due_at,
            completed_at = excluded.completed_at, updated_at = excluded.updated_at
        `;
        await tx`
          insert into operational_job (
            id, type, status, dedupe_key, payload, run_after, attempts,
            max_attempts, created_at, updated_at
          ) values (
            ${fixedId("6", 100 + feedbackRequestIndex)}, 'feedback_reminder',
            'pending', ${`feedback:${requestId}:available`},
            ${tx.json({ requestId })}, ${dueAt}, 0, 5, ${acceptedAt}, ${acceptedAt}
          ) on conflict (dedupe_key) do nothing
        `;
        if (completed) {
          const feedbackId = fixedId("5", 101);
          await tx`
            insert into introduction_feedback (
              id, request_id, connection_id, proposal_id,
              participant_profile_id, user_id, current_revision_number,
              submitted_at, created_at, updated_at
            ) values (
              ${feedbackId}, ${requestId}, ${feedbackConnectionId},
              ${feedbackProposalId}, ${member.profileId}, ${member.id}, 1,
              ${now}, ${now}, ${now}
            ) on conflict (request_id) do nothing
          `;
          await tx`
            insert into feedback_revision (
              id, feedback_id, revision_number, answers, created_by_user_id,
              created_at
            ) values (
              ${fixedId("5", 102)}, ${feedbackId}, 1,
              ${tx.json({
                checkpoint: "initial_conversation",
                conversationStatus: "conversation_natural",
                profileMatchRating: 4,
                operatorReasonRating: 5,
                nextIntroductionImprovement:
                  "공통 취미를 조금 더 구체적으로 알려주면 좋겠습니다.",
              })},
              ${member.id}, ${now}
            ) on conflict (feedback_id, revision_number) do nothing
          `;
        }
      }
    }

    const reportId = fixedId("5", 201);
    const reportWithoutEvidenceId = fixedId("5", 202);
    const caseId = fixedId("5", 211);
    const secondCaseId = fixedId("5", 212);
    await tx`
      insert into member_report (
        id, reporter_user_id, reporter_profile_id, reported_profile_id,
        proposal_id, connection_id, category, severity, description,
        occurred_at, contact_ongoing, currently_unsafe, wants_block,
        wants_support_contact, details, created_at
      ) values (
        ${reportId}, ${members[8].id}, ${members[8].profileId},
        ${members[9].profileId}, ${feedbackProposalId}, ${feedbackConnectionId},
        'profile_or_photo_mismatch', 'medium',
        '개발용 가상 신고입니다. 실제 인물이나 실제 사건과 관련이 없으며 사진 인상이 등록 내용과 달랐다는 테스트 설명입니다.',
        ${now}, false, false, true, false,
        ${tx.json({ mismatchFields: ["photo"] })}, ${now}
      ) on conflict (id) do nothing
    `;
    await tx`
      insert into member_report (
        id, reporter_user_id, reporter_profile_id, reported_profile_id,
        proposal_id, connection_id, category, severity, description,
        occurred_at, contact_ongoing, currently_unsafe, wants_block,
        wants_support_contact, details, created_at
      ) values (
        ${reportWithoutEvidenceId}, ${members[9].id}, ${members[9].profileId},
        ${members[8].profileId}, ${feedbackProposalId}, ${feedbackConnectionId},
        'no_show', 'medium',
        '개발용 가상 노쇼 신고입니다. 약속 장소에 상대방이 나타나지 않은 상황을 운영 대기열에서 확인하기 위한 테스트 데이터입니다.',
        ${now}, false, false, false, true,
        ${tx.json({
          meetingDate: "2026-07-27",
          cancellationNoticeProvided: false,
          reporterAttemptedContact: true,
        })}, ${now}
      ) on conflict (id) do nothing
    `;
    await tx`
      insert into moderation_case (
        id, report_id, status, severity, created_at, updated_at
      ) values
        (${caseId}, ${reportId}, 'under_review', 'medium', ${now}, ${now}),
        (${secondCaseId}, ${reportWithoutEvidenceId}, 'new', 'medium', ${now}, ${now})
      on conflict (report_id) do nothing
    `;
    await tx`
      insert into moderation_case_event (
        id, case_id, actor_user_id, actor_kind, event_type, to_status,
        member_visible, message, metadata, created_at
      ) values
        (
          ${fixedId("5", 221)}, ${caseId}, ${members[8].id}, 'user',
          'report_submitted', 'new', true, '신고가 안전하게 접수되었습니다.',
          ${tx.json({ seeded: true })}, ${now}
        ),
        (
          ${fixedId("5", 222)}, ${secondCaseId}, ${members[9].id}, 'user',
          'report_submitted', 'new', true, '신고가 안전하게 접수되었습니다.',
          ${tx.json({ seeded: true })}, ${now}
        )
      on conflict (id) do nothing
    `;
    const seededEvidenceKey = fixedId("5", 231);
    await tx`
      insert into report_evidence (
        id, report_id, uploader_user_id, storage_key, content_type,
        byte_size, checksum_sha256, scan_status, sanitized, processed_at,
        created_at
      ) values (
        ${fixedId("5", 232)}, ${reportId}, ${members[8].id},
        ${seededEvidenceKey}, 'application/pdf', ${evidenceBytes.length},
        ${evidenceChecksum}, 'not_required', false, ${now}, ${now}
      ) on conflict (id) do nothing
    `;
    await tx`
      insert into member_block (
        blocker_profile_id, blocked_profile_id, created_by_user_id,
        proposal_id, source, source_reference_id, created_at
      ) values (
        ${members[8].profileId}, ${members[9].profileId}, ${members[8].id},
        ${feedbackProposalId}, 'report', ${reportId}, ${now}
      ) on conflict (blocker_profile_id, blocked_profile_id) do nothing
    `;
    await tx`
      insert into member_sanction (
        id, target_user_id, target_profile_id, case_id, action, status,
        reason, starts_at, expires_at, prior_account_status,
        prior_profile_status, applied_by_user_id, created_at, updated_at
      ) values (
        ${fixedId("5", 241)}, ${members[4].id}, ${members[4].profileId}, null,
        'warning', 'active',
        '개발 시드에서 운영자 제재 목록과 감사 경계를 확인하기 위한 가상 경고입니다.',
        ${now}, null, 'active', 'approved', ${admin.id}, ${now}, ${now}
      ) on conflict (id) do update set
        status = excluded.status, reason = excluded.reason,
        updated_at = excluded.updated_at
    `;
    const supportId = fixedId("5", 251);
    await tx`
      insert into support_request (
        id, user_id, category, status, subject, created_at, updated_at
      ) values (
        ${supportId}, ${members[0].id}, 'privacy_and_deletion',
        'in_review', '개인정보 보존 기간 문의', ${now}, ${now}
      ) on conflict (id) do update set
        status = excluded.status, updated_at = excluded.updated_at
    `;
    await tx`
      insert into support_message (
        id, request_id, author_user_id, author_role, kind, body, created_at
      ) values (
        ${fixedId("5", 252)}, ${supportId}, ${members[0].id}, 'member',
        'member_message',
        '계정 삭제를 요청하면 결제와 안전 기록이 얼마나 보존되는지 알고 싶습니다.',
        ${now}
      ) on conflict (id) do nothing
    `;
    await tx`
      insert into deletion_request (
        id, user_id, status, reason, requested_at, eligible_at,
        created_at, updated_at
      ) values (
        ${fixedId("5", 261)}, ${members[3].id}, 'scheduled',
        '개발 시드의 삭제·보존 수명주기 확인용 요청입니다.', ${now},
        ${new Date(now.getTime() + 30 * 24 * 3600000)}, ${now}, ${now}
      ) on conflict (user_id) do update set
        status = excluded.status, reason = excluded.reason,
        requested_at = excluded.requested_at, eligible_at = excluded.eligible_at,
        updated_at = excluded.updated_at
    `;
    await tx`
      insert into data_export_request (
        id, user_id, status, requested_at, failure_code, created_at, updated_at
      ) values (
        ${fixedId("5", 271)}, ${members[1].id}, 'failed', ${now},
        'SEEDED_RETRY_EXAMPLE', ${now}, ${now}
      ) on conflict (id) do update set
        status = excluded.status, failure_code = excluded.failure_code,
        updated_at = excluded.updated_at
    `;
    await tx`
      insert into operational_job (
        id, type, status, dedupe_key, payload, run_after, attempts,
        max_attempts, failure_reason, created_at, updated_at
      ) values (
        ${fixedId("5", 281)}, 'payment_event_reconciliation', 'failed',
        'seed:failed-operation',
        ${tx.json({ paymentEventId: fixedId("5", 999) })}, ${now}, 2, 5,
        'SEEDED_RECONCILIATION_REQUIRED', ${now}, ${now}
      ) on conflict (dedupe_key) do update set
        status = excluded.status, failure_reason = excluded.failure_reason,
        updated_at = excluded.updated_at
    `;
  });
} finally {
  await sql.end();
}

const storageRoot = path.resolve(
  process.env.LOCAL_PRIVATE_STORAGE_DIR ?? ".private-storage",
);
await mkdir(storageRoot, { recursive: true, mode: 0o700 });
for (const photo of photos) {
  await writeFile(path.join(storageRoot, photo.storageKey), photoBytes, {
    mode: 0o600,
  });
}
await writeFile(path.join(storageRoot, fixedId("5", 231)), evidenceBytes, {
  mode: 0o600,
});

console.log("Development-only fictional accounts created:");
console.log(`- Member A: ${members[0].email}`);
console.log(`- Member B: ${members[1].email}`);
console.log(`- Operator: ${operator.email}`);
console.log(`- Admin: ${admin.email}`);
console.log(`Shared password: ${password}`);
console.log("All phone numbers use a deliberately non-dialable +82 00 prefix.");
