import type { LimitedIntroductionSnapshot } from "@/db/schema";

const militaryLabels: Record<string, string> = {
  not_applicable: "해당 없음",
  completed: "군필",
  exempt: "면제",
  serving: "복무 중",
  prefer_not_to_say: "응답하지 않음",
};

export function MemberSnapshot({
  snapshot,
  reason,
  photoUrls,
}: {
  snapshot: LimitedIntroductionSnapshot;
  reason: string;
  photoUrls: string[];
}) {
  return (
    <article className="introduction-card">
      <div className="introduction-photo-grid">
        {photoUrls.map((url, index) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img alt={`${snapshot.displayName}님의 소개 사진 ${index + 1}`} key={url} src={url} />
        ))}
      </div>
      <div className="introduction-identity">
        <div>
          <p className="eyebrow">회원님께 이분을 소개하고 싶어요</p>
          <h1>{snapshot.displayName} · {snapshot.age}세</h1>
          <p>
            {[
              snapshot.activityRegion,
              snapshot.occupationDisplay,
              snapshot.religion,
              snapshot.heightCm ? `${snapshot.heightCm}cm` : undefined,
              snapshot.military
                ? militaryLabels[snapshot.military] ?? snapshot.military
                : undefined,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      <section className="introduction-reason">
        <h2>소개드리고 싶은 이유</h2>
        <p>{reason}</p>
      </section>
      <section className="snapshot-section">
        <h2>직접 작성한 소개</h2>
        <p>{snapshot.introduction}</p>
      </section>
      <div className="snapshot-highlight-grid">
        <section>
          <h2>생활과 관심사</h2>
          <ul>
            {[...snapshot.lifestyleHighlights, ...snapshot.interestHighlights].map(
              (item) => <li key={item}>{item}</li>,
            )}
          </ul>
        </section>
        <section>
          <h2>관계에서 중요하게 생각하는 것</h2>
          <ul>
            {snapshot.relationshipHighlights.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </div>
    </article>
  );
}
