import "server-only";

import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";

import { getServerEnv } from "@/config/env";
import { createPrivatePhotoStorage } from "@/features/profile/storage";

export const evidenceContentTypes = [
  "image/jpeg",
  "image/png",
  "application/pdf",
] as const;

export type EvidenceContentType = (typeof evidenceContentTypes)[number];

export type PreparedEvidence = {
  bytes: Uint8Array;
  contentType: EvidenceContentType;
  checksumSha256: string;
  storageKey: string;
  sanitized: boolean;
};

export interface MalwareScanner {
  scan(
    bytes: Uint8Array,
    contentType: EvidenceContentType,
  ): Promise<"clean" | "rejected">;
}

class DisabledMalwareScanner implements MalwareScanner {
  async scan(): Promise<"clean"> {
    return "clean";
  }
}

class HttpMalwareScanner implements MalwareScanner {
  constructor(
    private readonly url: string,
    private readonly secret: string,
  ) {}

  async scan(
    bytes: Uint8Array,
    contentType: EvidenceContentType,
  ): Promise<"clean" | "rejected"> {
    const response = await fetch(this.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.secret}`,
        "Content-Type": contentType,
      },
      body: Buffer.from(bytes),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error("EVIDENCE_SCAN_UNAVAILABLE");
    const payload = (await response.json()) as { result?: unknown };
    if (payload.result === "clean") return "clean";
    if (payload.result === "rejected") return "rejected";
    throw new Error("EVIDENCE_SCAN_INVALID_RESPONSE");
  }
}

export function createMalwareScanner(
  environment: NodeJS.ProcessEnv = process.env,
): MalwareScanner {
  const required = environment.EVIDENCE_SECURITY_PROCESSING_REQUIRED === "true";
  const mode = environment.EVIDENCE_MALWARE_SCANNER ?? "disabled";
  if (mode === "disabled") {
    if (required) throw new Error("EVIDENCE_SCANNER_REQUIRED");
    return new DisabledMalwareScanner();
  }
  if (mode === "http") {
    const url = environment.EVIDENCE_MALWARE_SCAN_URL;
    const secret = environment.EVIDENCE_MALWARE_SCAN_SECRET;
    if (!url || !secret) throw new Error("EVIDENCE_SCANNER_CONFIG_MISSING");
    if (environment.NODE_ENV === "production" && !url.startsWith("https://")) {
      throw new Error("EVIDENCE_SCANNER_HTTPS_REQUIRED");
    }
    return new HttpMalwareScanner(url, secret);
  }
  throw new Error("EVIDENCE_SCANNER_INVALID");
}

export function prepareEvidence(input: {
  bytes: Uint8Array;
  declaredContentType: string;
  maxBytes: number;
}): PreparedEvidence {
  if (input.bytes.byteLength < 8 || input.bytes.byteLength > input.maxBytes) {
    throw new Error("EVIDENCE_SIZE_INVALID");
  }
  if (!evidenceContentTypes.includes(input.declaredContentType as EvidenceContentType)) {
    throw new Error("EVIDENCE_TYPE_INVALID");
  }
  const contentType = detectEvidenceType(input.bytes);
  if (contentType !== input.declaredContentType) {
    throw new Error("EVIDENCE_SIGNATURE_MISMATCH");
  }
  const sanitized =
    contentType === "image/jpeg"
      ? stripJpegMetadata(input.bytes)
      : contentType === "image/png"
        ? stripPngMetadata(input.bytes)
        : input.bytes;
  return {
    bytes: sanitized,
    contentType,
    checksumSha256: createHash("sha256").update(sanitized).digest("hex"),
    storageKey: randomUUID(),
    sanitized: contentType !== "application/pdf",
  };
}

export async function storePreparedEvidence(
  evidence: PreparedEvidence,
): Promise<void> {
  const storage = createPrivatePhotoStorage();
  await storage.put(evidence.storageKey, {
    bytes: evidence.bytes,
    contentType: evidence.contentType,
  });
}

export function signEvidenceAccess(input: {
  evidenceId: string;
  viewerUserId: string;
  expiresAt: number;
  secret?: string;
}): string {
  const secret = input.secret ?? getServerEnv().BETTER_AUTH_SECRET;
  return createHmac("sha256", secret)
    .update(`${input.evidenceId}:${input.viewerUserId}:${input.expiresAt}`)
    .digest("hex");
}

export function createEvidenceAccessExpiry(): number {
  return Date.now() + getServerEnv().EVIDENCE_ACCESS_TTL_SECONDS * 1000;
}

export function verifyEvidenceAccess(input: {
  evidenceId: string;
  viewerUserId: string;
  expiresAt: number;
  signature: string;
  now?: number;
  secret?: string;
}): boolean {
  if (!Number.isInteger(input.expiresAt) || input.expiresAt < (input.now ?? Date.now())) {
    return false;
  }
  const expected = signEvidenceAccess(input);
  const expectedBytes = Buffer.from(expected, "hex");
  const actualBytes = Buffer.from(input.signature, "hex");
  return (
    expectedBytes.length === actualBytes.length &&
    timingSafeEqual(expectedBytes, actualBytes)
  );
}

function detectEvidenceType(bytes: Uint8Array): EvidenceContentType {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (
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
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "application/pdf";
  }
  throw new Error("EVIDENCE_SIGNATURE_INVALID");
}

function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = [bytes.slice(0, 2)];
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff || offset + 1 >= bytes.length) {
      throw new Error("EVIDENCE_JPEG_INVALID");
    }
    const marker = bytes[offset + 1]!;
    if (marker === 0xda || marker === 0xd9) {
      chunks.push(bytes.slice(offset));
      return concatenate(chunks);
    }
    if (offset + 3 >= bytes.length) throw new Error("EVIDENCE_JPEG_INVALID");
    const length = (bytes[offset + 2]! << 8) | bytes[offset + 3]!;
    if (length < 2 || offset + 2 + length > bytes.length) {
      throw new Error("EVIDENCE_JPEG_INVALID");
    }
    const end = offset + 2 + length;
    if (![0xe1, 0xe2, 0xed, 0xfe].includes(marker)) {
      chunks.push(bytes.slice(offset, end));
    }
    offset = end;
  }
  throw new Error("EVIDENCE_JPEG_INVALID");
}

function stripPngMetadata(bytes: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = [bytes.slice(0, 8)];
  const strippedTypes = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);
  let offset = 8;
  let sawEnd = false;
  while (offset + 12 <= bytes.length) {
    const length =
      bytes[offset]! * 2 ** 24 +
      bytes[offset + 1]! * 2 ** 16 +
      bytes[offset + 2]! * 2 ** 8 +
      bytes[offset + 3]!;
    const end = offset + 12 + length;
    if (end > bytes.length) throw new Error("EVIDENCE_PNG_INVALID");
    const type = Buffer.from(bytes.slice(offset + 4, offset + 8)).toString("ascii");
    if (!strippedTypes.has(type)) chunks.push(bytes.slice(offset, end));
    offset = end;
    if (type === "IEND") {
      sawEnd = true;
      break;
    }
  }
  if (!sawEnd || offset !== bytes.length) throw new Error("EVIDENCE_PNG_INVALID");
  return concatenate(chunks);
}

function concatenate(chunks: Uint8Array[]): Uint8Array {
  const size = chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}
