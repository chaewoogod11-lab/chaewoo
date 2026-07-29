import "server-only";

import { createHmac } from "node:crypto";

export const CONTACT_CONSENT_TEXT_VERSION = "2026-07-phase4-draft";

export const CONTACT_CONSENT_TEXT =
  "양쪽 결제가 완료되면 상대방에게 인증된 휴대전화 번호를 공개하는 데 동의합니다.";

export function maskVerifiedMobile(phoneNumber: string): string {
  if (/^\+8210\d{8}$/.test(phoneNumber)) {
    return `010-****-${phoneNumber.slice(-4)}`;
  }
  return `${phoneNumber.slice(0, 3)}-****-${phoneNumber.slice(-4)}`;
}

export function contactFingerprint(
  phoneNumber: string,
  serverSecret: string,
): string {
  return createHmac("sha256", serverSecret).update(phoneNumber).digest("hex");
}

export function buildContactRequestMetadata(
  requestHeaders: Headers,
  input: { serverSecret: string; trustedIpHeader?: string },
): Record<string, unknown> {
  const userAgent = requestHeaders.get("user-agent") ?? "";
  const requestId = (requestHeaders.get("x-request-id") ?? "").slice(0, 100);
  const trustedIp = input.trustedIpHeader
    ? (requestHeaders.get(input.trustedIpHeader) ?? "")
    : "";
  return {
    ...(requestId ? { requestId } : {}),
    ...(userAgent
      ? {
          userAgentFingerprint: createHmac(
            "sha256",
            input.serverSecret,
          )
            .update(userAgent)
            .digest("hex"),
        }
      : {}),
    ...(trustedIp
      ? {
          ipFingerprint: createHmac("sha256", input.serverSecret)
            .update(trustedIp)
            .digest("hex"),
        }
      : {}),
  };
}
