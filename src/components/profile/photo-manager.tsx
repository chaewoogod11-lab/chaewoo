"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, useState } from "react";

type Photo = {
  id: string;
  position: number;
};

export function PhotoManager({
  initialPhotos,
  requiredPhotoCount,
}: {
  initialPhotos: Photo[];
  requiredPhotoCount: number;
}) {
  const router = useRouter();
  const [photos, setPhotos] = useState(initialPhotos);
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const body = new FormData();
      body.set("photo", file);
      const response = await fetch("/api/profile/photos", {
        method: "POST",
        body,
      });
      if (!response.ok) {
        setMessage(
          response.status === 409
            ? `사진은 정확히 ${requiredPhotoCount}장까지 등록할 수 있어요.`
            : "JPEG, PNG, WebP 형식의 5MB 이하 사진인지 확인해주세요.",
        );
        return;
      }
      const result = (await response.json()) as { photo: Photo };
      setPhotos((current) =>
        [...current, result.photo].sort((a, b) => a.position - b.position),
      );
      router.refresh();
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  async function remove(photoId: string) {
    setBusy(true);
    setMessage(undefined);
    try {
      const response = await fetch(`/api/profile/photos/${photoId}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        setMessage("현재 상태에서는 사진을 삭제할 수 없어요.");
        return;
      }
      setPhotos((current) =>
        current
          .filter((photo) => photo.id !== photoId)
          .map((photo, index) => ({ ...photo, position: index + 1 })),
      );
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function move(photoId: string, direction: -1 | 1) {
    const index = photos.findIndex((photo) => photo.id === photoId);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= photos.length) return;
    const ordered = [...photos];
    [ordered[index], ordered[nextIndex]] = [
      ordered[nextIndex]!,
      ordered[index]!,
    ];
    const normalized = ordered.map((photo, position) => ({
      ...photo,
      position: position + 1,
    }));
    setBusy(true);
    try {
      const response = await fetch("/api/profile/photos", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          photoIds: normalized.map((photo) => photo.id),
        }),
      });
      if (!response.ok) {
        setMessage("사진 순서를 바꾸지 못했습니다.");
        return;
      }
      setPhotos(normalized);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="photo-manager">
      <div className="photo-grid">
        {Array.from({ length: requiredPhotoCount }, (_, slot) => slot).map((slot) => {
          const photo = photos[slot];
          return photo ? (
            <article className="photo-card" key={photo.id}>
              {/* Authenticated same-origin endpoint; never a public object URL. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={`프로필 사진 ${slot + 1}`}
                src={`/api/profile/photos/${photo.id}`}
              />
              <div className="photo-controls">
                <button
                  aria-label="앞으로 이동"
                  disabled={
                    busy ||
                    slot === 0 ||
                    photos.length !== requiredPhotoCount
                  }
                  onClick={() => move(photo.id, -1)}
                  type="button"
                >
                  ←
                </button>
                <span>{slot + 1}</span>
                <button
                  aria-label="뒤로 이동"
                  disabled={
                    busy ||
                    slot === photos.length - 1 ||
                    photos.length !== requiredPhotoCount
                  }
                  onClick={() => move(photo.id, 1)}
                  type="button"
                >
                  →
                </button>
                <button
                  className="photo-delete"
                  disabled={busy}
                  onClick={() => remove(photo.id)}
                  type="button"
                >
                  삭제
                </button>
              </div>
            </article>
          ) : (
            <label className="photo-upload" key={slot}>
              <span>사진 {slot + 1}</span>
              <small>{slot === 0 ? "얼굴 정면" : slot === 1 ? "전체 분위기" : "취미·일상"}</small>
              <input
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                onChange={upload}
                type="file"
              />
            </label>
          );
        })}
      </div>
      {message ? (
        <p aria-live="polite" className="form-message">
          {message}
        </p>
      ) : null}
      <p className="privacy-note">
        사진은 공개 주소 없이 보관되며 회원 본인과 승인된 운영자만 볼 수
        있습니다. 원본 파일명은 저장하지 않습니다.
      </p>
    </div>
  );
}
