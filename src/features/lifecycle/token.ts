import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { getServerEnv } from "@/config/env";

type ExportTokenPayload = {
  exportId: string;
  userId: string;
  expiresAt: number;
};

function signature(payload: string): string {
  return createHmac("sha256", getServerEnv().BETTER_AUTH_SECRET)
    .update(`data-export:${payload}`)
    .digest("base64url");
}

export function createDataExportToken(input: ExportTokenPayload): string {
  const payload = Buffer.from(JSON.stringify(input)).toString("base64url");
  return `${payload}.${signature(payload)}`;
}

export function verifyDataExportToken(
  token: string,
  expected: { exportId: string; userId: string; now?: Date },
): boolean {
  const [payload, providedSignature, extra] = token.split(".");
  if (!payload || !providedSignature || extra) return false;
  const expectedSignature = signature(payload);
  const actual = Buffer.from(providedSignature);
  const wanted = Buffer.from(expectedSignature);
  if (
    actual.byteLength !== wanted.byteLength ||
    !timingSafeEqual(actual, wanted)
  ) {
    return false;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as ExportTokenPayload;
    const now = expected.now ?? new Date();
    return (
      parsed.exportId === expected.exportId &&
      parsed.userId === expected.userId &&
      Number.isSafeInteger(parsed.expiresAt) &&
      parsed.expiresAt > now.getTime()
    );
  } catch {
    return false;
  }
}
