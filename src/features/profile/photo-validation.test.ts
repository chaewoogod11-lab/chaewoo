import { describe, expect, it } from "vitest";

import {
  detectImageContentType,
  validateProfilePhoto,
} from "./photo-validation";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0, 1]);
const png = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 1,
]);
const webp = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
]);

describe("private photo validation", () => {
  it.each([
    [jpeg, "image/jpeg"],
    [png, "image/png"],
    [webp, "image/webp"],
  ] as const)("recognizes supported image signatures", (bytes, expected) => {
    expect(detectImageContentType(bytes)).toBe(expected);
  });

  it("rejects a declared type that disagrees with the bytes", () => {
    expect(() =>
      validateProfilePhoto({
        bytes: jpeg,
        declaredContentType: "image/png",
      }),
    ).toThrow("PHOTO_INVALID_TYPE");
  });

  it("rejects unsupported data even with an image declaration", () => {
    expect(() =>
      validateProfilePhoto({
        bytes: new Uint8Array([1, 2, 3, 4]),
        declaredContentType: "image/jpeg",
      }),
    ).toThrow("PHOTO_INVALID_TYPE");
  });

  it("rejects files larger than five MiB", () => {
    expect(() =>
      validateProfilePhoto({
        bytes: new Uint8Array(5 * 1024 * 1024 + 1),
        declaredContentType: "image/jpeg",
      }),
    ).toThrow("PHOTO_TOO_LARGE");
  });
});
