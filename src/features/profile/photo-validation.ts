import { createHash } from "node:crypto";

import {
  MAX_PROFILE_PHOTO_BYTES,
  REQUIRED_PROFILE_PHOTOS,
} from "./constants";

export type ValidatedPhoto = {
  bytes: Uint8Array;
  contentType: "image/jpeg" | "image/png" | "image/webp";
  byteSize: number;
  checksumSha256: string;
};

const allowedContentTypes = new Set<ValidatedPhoto["contentType"]>([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export function detectImageContentType(
  bytes: Uint8Array,
): ValidatedPhoto["contentType"] | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export function validateProfilePhoto(input: {
  bytes: Uint8Array;
  declaredContentType: string;
}): ValidatedPhoto {
  if (input.bytes.length === 0) {
    throw new Error("PHOTO_EMPTY");
  }

  if (input.bytes.length > MAX_PROFILE_PHOTO_BYTES) {
    throw new Error("PHOTO_TOO_LARGE");
  }

  const detected = detectImageContentType(input.bytes);
  if (
    !detected ||
    !allowedContentTypes.has(
      input.declaredContentType as ValidatedPhoto["contentType"],
    ) ||
    detected !== input.declaredContentType
  ) {
    throw new Error("PHOTO_INVALID_TYPE");
  }

  return {
    bytes: input.bytes,
    contentType: detected,
    byteSize: input.bytes.length,
    checksumSha256: createHash("sha256").update(input.bytes).digest("hex"),
  };
}

export function hasRequiredPhotos(
  photoCount: number,
  requiredPhotoCount = REQUIRED_PROFILE_PHOTOS,
): boolean {
  return photoCount === requiredPhotoCount;
}
