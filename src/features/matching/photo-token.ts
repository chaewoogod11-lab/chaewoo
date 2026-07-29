import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

function payload(input: {
  proposalId: string;
  photoId: string;
  userId: string;
  expires: number;
}): string {
  return `${input.proposalId}.${input.photoId}.${input.userId}.${input.expires}`;
}

export function createProposalPhotoExpiry(
  ttlSeconds: number,
  now = new Date(),
): number {
  return Math.floor(now.getTime() / 1000) + ttlSeconds;
}

export function signProposalPhotoToken(
  input: {
    proposalId: string;
    photoId: string;
    userId: string;
    expires: number;
  },
  secret: string,
): string {
  return createHmac("sha256", secret).update(payload(input)).digest("base64url");
}

export function verifyProposalPhotoToken(
  input: {
    proposalId: string;
    photoId: string;
    userId: string;
    expires: number;
    signature: string;
    nowSeconds?: number;
  },
  secret: string,
): boolean {
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(input.expires) || input.expires <= now) return false;
  const expected = signProposalPhotoToken(input, secret);
  const actualBuffer = Buffer.from(input.signature);
  const expectedBuffer = Buffer.from(expected);
  return (
    actualBuffer.length === expectedBuffer.length &&
    timingSafeEqual(actualBuffer, expectedBuffer)
  );
}
