import type { Metadata } from "next";
import Link from "next/link";

import { OnboardingStep } from "@/components/profile/onboarding-ui";
import { PhotoManager } from "@/components/profile/photo-manager";
import { getProductConfig } from "@/config/product";
import { requireRole } from "@/features/auth/guard";
import { getOwnProfileWorkspace } from "@/features/profile/repository";

export const metadata: Metadata = { title: "프로필 사진" };

export default async function PhotosPage() {
  const session = await requireRole(["member"]);
  const profile = await getOwnProfileWorkspace(session.user.id);
  const requiredPhotoCount = getProductConfig().profile.requiredPhotoCount;

  return (
    <OnboardingStep
      description={`최근 1년 이내의 자연스러운 사진을 정확히 ${requiredPhotoCount}장 등록해주세요.`}
      step={2}
      title="자연스러운 모습을 보여주세요"
    >
      <div className="step-card">
        <div className="photo-guidelines">
          <strong>사진 기준</strong>
          <ul>
            <li>본인만 나온 선명한 사진</li>
            <li>과도한 보정, 마스크·선글라스, 단체 사진 제외</li>
            <li>연락처나 SNS 아이디가 보이지 않는 사진</li>
          </ul>
        </div>
        <PhotoManager
          initialPhotos={profile.photos.map((photo) => ({
            id: photo.id,
            position: photo.position,
          }))}
          requiredPhotoCount={requiredPhotoCount}
        />
        <div className="form-actions step-actions">
          <Link className="button button-secondary" href="/onboarding/basic">
            이전
          </Link>
          <Link
            aria-disabled={profile.photos.length !== requiredPhotoCount}
            className={`button button-primary ${profile.photos.length !== requiredPhotoCount ? "is-disabled" : ""}`}
            href={profile.photos.length === requiredPhotoCount ? "/onboarding/lifestyle" : "/onboarding/photos"}
          >
            저장하고 계속하기
          </Link>
        </div>
      </div>
    </OnboardingStep>
  );
}
